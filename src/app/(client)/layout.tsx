import type { Viewport } from "next";

// Android: o teclado encolhe a página, então o botão preso no rodapé continua
// visível enquanto o cliente digita. Só aqui: no painel, a barra de baixo
// subiria junto e cobriria o formulário.
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default function ClientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-muted/30">
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-background shadow-sm">
        {children}
      </div>
    </div>
  );
}
