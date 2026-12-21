#!/usr/bin/env node
/**
 * Roda as etapas de verificação de uma atualização, uma por vez, e para na
 * primeira que falhar. Uso:
 *
 *   npm run etapas              todas as etapas (1 a 5)
 *   npm run etapas -- 3         só a etapa 3
 *   npm run etapas -- 2 4       da etapa 2 até a 4
 *   npm run etapas -- lista     só mostra as etapas
 *
 * Etapas de verificação (as de commit, migração, push e produção são manuais;
 * ver docs/fluxo-por-etapas.md).
 */
import { spawnSync } from "node:child_process";

const STEPS = [
  { n: 1, name: "Estado do git", cmd: "git", args: ["status", "--short"], info: true },
  { n: 2, name: "Tipos (tsc)", cmd: "npx", args: ["tsc", "--noEmit"] },
  { n: 3, name: "Lint (eslint)", cmd: "npx", args: ["eslint", "src"] },
  { n: 4, name: "Testes (vitest)", cmd: "npx", args: ["vitest", "run"] },
  { n: 5, name: "Build de produção (next build)", cmd: "npm", args: ["run", "build"] },
];

const args = process.argv.slice(2);
if (args[0] === "lista") {
  for (const s of STEPS) console.log(`${s.n}. ${s.name}`);
  process.exit(0);
}

const nums = args.map(Number).filter((n) => Number.isInteger(n));
const from = nums.length ? Math.min(...nums) : 1;
const to = nums.length ? Math.max(...nums) : STEPS.length;
const chosen = STEPS.filter((s) => s.n >= from && s.n <= to);
if (chosen.length === 0) {
  console.error("Nenhuma etapa com esse número. Use: npm run etapas -- lista");
  process.exit(2);
}

const results = [];
for (const step of chosen) {
  console.log(`\n=== Etapa ${step.n}: ${step.name} ===`);
  const started = Date.now();
  const run = spawnSync(step.cmd, step.args, { stdio: "inherit", shell: process.platform === "win32" });
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  const ok = run.status === 0;
  results.push({ ...step, ok, seconds });
  if (!ok && !step.info) {
    console.log(`\nFALHOU na etapa ${step.n} (${step.name}). Parei aqui.`);
    console.log("Cole a saída acima no Claude: \"Falhou na etapa " + step.n + ". Ache a causa raiz antes de corrigir.\"");
    break;
  }
}

console.log("\n=== Resumo ===");
for (const r of results) console.log(`${r.ok ? "OK    " : "FALHOU"}  ${r.n}. ${r.name} (${r.seconds}s)`);
const failed = results.some((r) => !r.ok && !r.info);
console.log(failed ? "\nResultado: NÃO PRONTO para commit." : "\nResultado: pronto para commit (etapa 5 do roteiro).");
process.exit(failed ? 1 : 0);
