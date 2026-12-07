import type { CapacitorConfig } from "@capacitor/cli";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * O app é uma casca nativa que abre o site publicado: as telas, o login e as
 * regras continuam num lugar só (o projeto Next.js), e uma melhoria no site
 * chega ao app sem publicar versão nova na loja.
 *
 * CAP_SERVER_URL é o endereço do site e fica gravado no app na hora do
 * `cap sync`. Sem barra no final.
 */
const url = process.env.CAP_SERVER_URL;
if (!url) {
  throw new Error(
    "Defina CAP_SERVER_URL antes de rodar o Capacitor. Ex.: https://seudominio.com.br " +
      "(ou http://10.0.2.2:3000 para testar no emulador com o site rodando no PC).",
  );
}

// A tela "Sem conexão" é aberta de dentro do app (https://localhost), então
// precisa do endereço completo do site para o botão "Tentar de novo".
const offline = readFileSync(join(__dirname, "offline.template.html"), "utf8");
writeFileSync(join(__dirname, "www", "offline.html"), offline.replace("__SITE_URL__", url));

const config: CapacitorConfig = {
  appId: "br.com.barbearia.agenda",
  appName: "Barbearia",
  webDir: "www",
  server: {
    url,
    // Mesma entrada do PWA: quem não está logado é mandado para /login.
    appStartPath: "/admin",
    // http só para teste local; o app publicado usa https.
    cleartext: url.startsWith("http://"),
    errorPath: "offline.html",
  },
};

export default config;
