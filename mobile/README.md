# App Android e iOS

Casca nativa (Capacitor) que abre o site publicado, começando em `/admin`. As telas e as
regras continuam no projeto Next.js: mudou o site, o app muda junto, sem nova versão na loja.
Precisa de internet; sem conexão, mostra "Sem conexão" com um botão para tentar de novo.

## Preparar

```bash
cd mobile
npm install
export CAP_SERVER_URL=https://SEU-DOMINIO   # PowerShell: $env:CAP_SERVER_URL="https://SEU-DOMINIO"
npx cap sync
```

O endereço fica gravado no app no `cap sync`. **Rode o `sync` de novo antes de cada build.** Um `sync` com `http` libera conexão sem
criptografia em `android/app/src/main/`: não faça commit disso.

## Android

- Android Studio: `npx cap open android`. Pelo terminal, aponte `JAVA_HOME` para o JDK do
  Android Studio (`C:\Program Files\Android\Android Studio\jbr`; o Java 8 não serve) e rode
  `./gradlew assembleDebug` dentro de `android/`.
- Teste no emulador com o site no PC: `CAP_SERVER_URL=http://10.0.2.2:3000`, `npm run build &&
  npm start` na raiz, instale o APK e libere a rede local (Android 17+):
  `adb shell pm grant br.com.barbearia.agenda android.permission.ACCESS_LOCAL_NETWORK`.
  A permissão e o http existem só no build de teste (`app/src/debug/`).

## iOS

Só compila em macOS com Xcode: `npm install`, `npx cap sync ios`, `npx cap open ios`,
escolha o time em *Signing & Capabilities* e rode. **Ainda não foi compilado nem testado.**

## Antes de publicar

1. Publicar o site (HTTPS) e usar esse endereço no `CAP_SERVER_URL`.
2. Confirmar `appId` (`br.com.barbearia.agenda`) e nome em `capacitor.config.ts`, em
   `android/app/build.gradle` e no Xcode. **Depois de publicado, o appId não muda.**
3. Google Play: conta de desenvolvedor (taxa única), chave de assinatura (guarde fora do Git)
   e `./gradlew bundleRelease`.
4. App Store: Apple Developer Program (anual). A Apple costuma recusar apps que são só um site
   embrulhado (diretriz 4.2); vale incluir notificação de novo agendamento antes de enviar.
5. Para as lojas: a política de privacidade fica em `https://SEU-DOMINIO/privacidade` (preencha
   antes os dados da empresa em `src/app/privacidade/page.tsx`) e a exclusão de conta em
   Mais → Minha conta.

6. A tela **Plano** manda pagar a assinatura por fora (Pix/WhatsApp). As lojas, principalmente a
   da Apple, podem recusar isso (regras de pagamento no app, diretriz 3.1). Revise antes de enviar.

## Limitações

- Sem notificações push.
- "Imprimir" (pôster do QR) e o download do QR em Divulgar não funcionam dentro do app; use o
  navegador.
- Na primeira tela, o botão voltar do Android não faz nada (não fecha o app).
- Falta testar em aparelho real e com HTTPS: "Confirmar no WhatsApp" da agenda e os botões de
  copiar.
- Ícone gerado de `assets/logo.png` (512 px). Para a loja, troque por 1024 px e rode
  `npx @capacitor/assets generate`.
