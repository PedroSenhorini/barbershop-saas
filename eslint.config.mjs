import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // App das lojas: projeto separado, com dependências próprias.
    "mobile/**",
    // Ferramentas de agentes (fora do git; podem conter cópias do projeto).
    ".agents/**",
    ".aider-desk/**",
    ".claude/**",
    // Scripts de desenvolvimento do teste ponta a ponta do WhatsApp (fora do app).
    "scripts/whatsapp-e2e/**",
  ]),
]);

export default eslintConfig;
