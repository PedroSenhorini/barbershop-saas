/**
 * `npm run test:whatsapp` — validação ponta a ponta do agente de WhatsApp.
 *
 *   1. contrato: o cliente do app contra a Evolution REAL (Docker local)        → contract.mts
 *   2. fluxo do agente com o Supabase real e IA com roteiro                     → pipeline.mts
 *   3. o app REAL (next start) recebendo webhooks da Evolution real e do cron  → http.mts
 *
 * Escreve na barbearia de TESTE (E2E_SHOP_SLUG) e apaga tudo no final. Veja docs/whatsapp-agente.md.
 * Opções:  --skip-build   reaproveita o .next atual
 *          --only=contract|pipeline|http   roda só uma camada
 *          --cleanup      apaga restos de uma execução interrompida e sai
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { PHONE_PREFIX, ROOT, TEST_CONNECTION_PHONES, cfg, findShop, rest, sleep, waitFor } from "./common.mts";

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(n);
const only = args.find((a) => a.startsWith("--only="))?.split("=")[1];
const dir = fileURLToPath(new URL(".", import.meta.url));
const tsxCli = createRequire(import.meta.url).resolve("tsx/cli");
const PORTS = { evolution: 8080, fake: cfg.fakePort, app: 3100 };

const log = (m: string) => console.log(m);
const die = (m: string): never => { console.error("\n❌ " + m); process.exit(1); };
const portFree = (port: number) =>
  new Promise<boolean>((resolve) => {
    const s = net.createServer();
    s.once("error", () => resolve(false));
    s.once("listening", () => s.close(() => resolve(true)));
    s.listen(port, "0.0.0.0");
  });

// ---------------------------------------------------------------- limpeza de restos
async function cleanupLeftovers() {
  const shop = await findShop();
  const conns = await rest(`whatsapp_connections?select=*&barbershop_id=eq.${shop}`);
  if (conns[0]) {
    if (TEST_CONNECTION_PHONES.includes(conns[0].phone ?? "") || conns[0].status === "desconectado") {
      await rest(`whatsapp_connections?barbershop_id=eq.${shop}`, { method: "DELETE" });
      log("conexão de teste removida");
    } else {
      die(`A conexão de WhatsApp de "${cfg.shopSlug}" parece REAL (número ${conns[0].phone}); não vou apagar. Use outra barbearia de teste.`);
    }
  }
  for (const p of [PHONE_PREFIX.pipeline, PHONE_PREFIX.http]) {
    await rest(`appointments?barbershop_id=eq.${shop}&customer_phone=like.${p}*`, { method: "DELETE" });
    await rest(`customers?barbershop_id=eq.${shop}&phone=like.${p}*`, { method: "DELETE" });
    await rest(`whatsapp_conversations?barbershop_id=eq.${shop}&remote_jid=like.${p.replace("119", "55119")}*`, { method: "DELETE" });
  }
  await rest(`whatsapp_conversations?barbershop_id=eq.${shop}&remote_jid=eq.987654321000111@lid`, { method: "DELETE" });
  await rest(`appointments?barbershop_id=eq.${shop}&customer_phone=eq.11900002050`, { method: "DELETE" });
  await rest(`customers?barbershop_id=eq.${shop}&phone=eq.11900002050`, { method: "DELETE" });
  await rest(`whatsapp_conversations?barbershop_id=eq.${shop}&remote_jid=like.*11900002050*`, { method: "DELETE" });
  log("restos de teste apagados");
}

if (flag("--cleanup")) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) die("Faltam as chaves do Supabase no .env.local.");
  await cleanupLeftovers();
  process.exit(0);
}

// ---------------------------------------------------------------- pré-requisitos
log("== Pré-requisitos");
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) die("Faltam NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY no .env.local.");
if (!cfg.shopSlug) {
  die(
    "Defina a barbearia de TESTE onde os dados serão criados e apagados:\n" +
      "   E2E_SHOP_SLUG=slug-da-barbearia-de-teste  (no .env.local ou no comando)\n" +
      "Use uma conta de teste, nunca a de um cliente: o teste grava conversas e agendamentos nela (e apaga no fim).",
  );
}
const dockerOk = spawnSync("docker", ["info", "--format", "{{.ServerVersion}}"], { encoding: "utf8" });
if (dockerOk.status !== 0 || !dockerOk.stdout.trim()) die("O Docker não está rodando. Abra o Docker Desktop e tente de novo.");
for (const [name, port] of Object.entries(PORTS)) {
  if (!(await portFree(port))) die(`A porta ${port} (${name}) já está em uso. Feche o que estiver usando (ex.: outra Evolution, npm run dev, next start) e tente de novo.`);
}
const shopId = await findShop().catch((e: unknown) => die((e as Error).message));
if ((await rest(`whatsapp_connections?select=barbershop_id&barbershop_id=eq.${shopId}`)).length) {
  die(`"${cfg.shopSlug}" já tem uma conexão de WhatsApp. Se for resto de uma execução interrompida, rode: npm run test:whatsapp -- --cleanup`);
}
log(`   Supabase: ${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).host}`);
log(`   Barbearia de teste: ${cfg.shopSlug}`);
log(`   Docker ${dockerOk.stdout.trim()} · portas ${Object.values(PORTS).join(", ")} livres`);

// ---------------------------------------------------------------- estado a desfazer
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wa-e2e-"));
const secrets = {
  PG_PASSWORD: crypto.randomBytes(12).toString("hex"),
  EVO_KEY: crypto.randomBytes(24).toString("hex"),
  WEBHOOK_SECRET: crypto.randomBytes(16).toString("hex"),
  CRON_SECRET: crypto.randomBytes(16).toString("hex"),
};
const sentFile = path.join(tmp, "sent.jsonl");
const compose = ["compose", "-p", "wa-e2e", "-f", path.join(dir, "docker-compose.yml"), "--env-file", path.join(tmp, ".env")];
let dockerUp = false;
let app: ChildProcess | null = null;
let fake: http.Server | null = null;
let tornDown = false;

function killTree(child: ChildProcess | null) {
  if (!child?.pid) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else child.kill("SIGTERM");
}
function teardown() {
  if (tornDown) return;
  tornDown = true;
  log("\n== Limpeza do ambiente");
  killTree(app);
  fake?.close();
  if (dockerUp) {
    spawnSync("docker", [...compose, "down", "-v", "--remove-orphans"], { stdio: "ignore" });
    log("   containers e volumes do Docker removidos");
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}
for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    teardown();
    process.exit(130);
  });
}

// ---------------------------------------------------------------- execução
const results: { name: string; ok: boolean; line: string }[] = [];

function runTest(name: string, file: string, extraEnv: Record<string, string> = {}): Promise<void> {
  log(`\n== ${name}`);
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [tsxCli, path.join(dir, file)], {
      cwd: ROOT,
      env: {
        ...process.env,
        E2E_SHOP_SLUG: cfg.shopSlug,
        E2E_EVO_URL: `http://localhost:${PORTS.evolution}`,
        E2E_EVO_KEY: secrets.EVO_KEY,
        E2E_WEBHOOK_SECRET: secrets.WEBHOOK_SECRET,
        E2E_CRON_SECRET: secrets.CRON_SECRET,
        E2E_APP_URL: `http://localhost:${PORTS.app}`,
        E2E_FAKE_PORT: String(PORTS.fake),
        E2E_SENT_FILE: sentFile,
        AI_SDK_LOG_WARNINGS: "false",
        ...extraEnv,
      },
      stdio: ["ignore", "pipe", "inherit"],
    });
    let out = "";
    child.stdout!.on("data", (d) => {
      out += d;
      process.stdout.write(d);
    });
    child.on("exit", (code) => {
      const line = /RESULTADO: .*/.exec(out)?.[0] ?? "sem resultado (o teste caiu antes de terminar)";
      results.push({ name, ok: code === 0, line });
      resolve();
    });
  });
}

const want = (layer: string) => !only || only === layer;
try {
  if (!flag("--skip-build") && want("http")) {
    log("\n== Build do app (necessário para a camada HTTP; use --skip-build para pular)");
    const b = spawnSync("npm", ["run", "build"], { cwd: ROOT, stdio: "inherit", shell: true, env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } });
    if (b.status !== 0) die("O build falhou.");
  } else if (want("http") && !fs.existsSync(path.join(ROOT, ".next", "BUILD_ID"))) {
    die("Não há build (.next). Rode sem --skip-build.");
  }

  log("\n== Evolution API v2 em Docker (a primeira vez baixa as imagens, ~1 GB)");
  fs.writeFileSync(path.join(tmp, ".env"), Object.entries(secrets).map(([k, v]) => `${k}=${v}`).join("\n") + "\n");
  const up = spawnSync("docker", [...compose, "up", "-d"], { stdio: "inherit" });
  dockerUp = true;
  if (up.status !== 0) die("Não consegui subir a Evolution no Docker.");
  const ready = await waitFor(async () => (await fetch(`http://localhost:${PORTS.evolution}/`).then((r) => r.ok).catch(() => false)) || null, 120_000, 2000);
  if (!ready) die("A Evolution não respondeu em 2 minutos.");
  log("   Evolution no ar");

  if (want("contract")) await runTest("Camada 1 — contrato com a Evolution real", "contract.mts");
  if (want("pipeline")) await runTest("Camada 2 — fluxo do agente (Supabase real, IA com roteiro)", "pipeline.mts");

  if (want("http")) {
    // Evolution falsa: só anota o que o app tenta enviar.
    fs.writeFileSync(sentFile, "");
    fake = http.createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        res.setHeader("content-type", "application/json");
        if (req.url?.startsWith("/message/sendText/")) {
          const b = JSON.parse(body || "{}");
          fs.appendFileSync(sentFile, JSON.stringify({ t: Date.now(), to: b.number, text: b.text, delay: b.delay }) + "\n");
          return res.end(JSON.stringify({ key: { id: "FAKE-" + Date.now() } }));
        }
        if (req.url?.startsWith("/instance/connectionState/")) return res.end('{"instance":{"state":"open"}}');
        res.end("{}");
      });
    });
    await new Promise<void>((r) => fake!.listen(PORTS.fake, r));

    log("\n== Subindo o app (next start) com a Evolution falsa para os envios");
    app = spawn(process.execPath, [path.join(ROOT, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(PORTS.app)], {
      cwd: ROOT,
      env: {
        ...process.env,
        EVOLUTION_API_URL: `http://localhost:${PORTS.fake}`,
        EVOLUTION_API_KEY: "chave-falsa",
        EVOLUTION_WEBHOOK_SECRET: secrets.WEBHOOK_SECRET,
        CRON_SECRET: secrets.CRON_SECRET,
        // Sem chave de IA: o app tem de cair no plano B ("Já vou te responder").
        AI_GATEWAY_API_KEY: "",
        VERCEL_OIDC_TOKEN: "",
        NEXT_PUBLIC_SITE_URL: `http://host.docker.internal:${PORTS.app}`,
      },
      stdio: ["ignore", "ignore", "inherit"],
    });
    const appUp = await waitFor(async () => (await fetch(`http://localhost:${PORTS.app}/login`).then((r) => r.ok).catch(() => false)) || null, 60_000, 1000);
    if (!appUp) die("O app não subiu em 60 s.");
    await runTest("Camada 3 — app real (HTTP) + Evolution real + Supabase real", "http.mts");
  }
} finally {
  teardown();
}

// ---------------------------------------------------------------- resumo
log("\n================ RESUMO ================");
for (const r of results) log(`${r.ok ? "✅" : "❌"} ${r.name}\n     ${r.line}`);
const allOk = results.length > 0 && results.every((r) => r.ok);
log(allOk ? "\n✅ Tudo certo." : "\n❌ Há falhas (veja as linhas ❌ acima).");
await sleep(50);
process.exit(allOk ? 0 : 1);
