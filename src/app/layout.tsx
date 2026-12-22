import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TouchActive } from "@/components/touch-active";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Base das URLs absolutas (og:image e canonical). Ao trocar de domínio,
  // defina NEXT_PUBLIC_SITE_URL; sem ela, vale o endereço de produção atual.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://talco.vercel.app"),
  title: "Talco — agenda online para barbearia, com confirmação no WhatsApp",
  alternates: { canonical: "./" },
  description:
    "Seus clientes agendam sozinhos pelo link. Você confirma com um toque e o aviso chega no WhatsApp deles.",
  appleWebApp: {
    capable: true,
    title: "Talco",
    // "default": o iPhone escolhe a barra de status (clara ou escura) pelo
    // tema do sistema. "black-translucent" deixaria texto branco sobre o
    // cabeçalho branco do tema claro.
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  // Conteúdo até as bordas do iPhone; os cabeçalhos e a barra de baixo
  // compensam com env(safe-area-inset-*).
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f8f5" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1220" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning: o next-themes põe a classe "dark" no <html>
    // antes do React hidratar (sem piscar branco no tema escuro).
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
          <TouchActive />
          {children}
          <Toaster position="top-center" richColors />
        </ThemeProvider>
      </body>
    </html>
  );
}
