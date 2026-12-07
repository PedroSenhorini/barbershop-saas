"use client";

/** Falha no layout raiz: substitui a página inteira, sem os estilos globais. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: "system-ui, sans-serif", textAlign: "center", padding: "30vh 24px" }}>
        <title>Algo deu errado</title>
        <h2>Algo deu errado</h2>
        <p>Confira a internet e tente de novo.</p>
        <button style={{ minHeight: 48, padding: "0 28px", font: "inherit" }} onClick={() => retry()}>
          Tentar de novo
        </button>
      </body>
    </html>
  );
}
