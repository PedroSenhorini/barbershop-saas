import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Só vale em `next dev`: sem isto, abrir o app pelo IP da rede (ex.: testar
  // no celular) carrega a página mas bloqueia os scripts, e nada responde ao
  // toque. Libera as faixas de rede local e o IP atual desta máquina.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
  headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Nenhum site pode abrir o painel num iframe para roubar cliques.
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // O link /h/<token> é uma credencial: outros sites não recebem o caminho.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  poweredByHeader: false,
};

export default nextConfig;
