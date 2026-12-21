/**
 * Imagem vertical 1080x1920 para status do WhatsApp e stories do Instagram,
 * com o QR de agendamento. Desenhada com ImageResponse (next/og): só estilos
 * inline e flexbox. O conteúdo fica longe do topo e da base, onde o Instagram
 * e o WhatsApp põem a barra de perfil e o campo de resposta.
 */

export const STORY_SIZE = { width: 1080, height: 1920 };

export function StoryCard({
  name,
  qrDataUrl,
  address,
  hours,
}: {
  name: string;
  /** QR em SVG como data URL (gerado por lib/qr.ts). */
  qrDataUrl: string;
  /** Endereço de agendamento sem "https://". */
  address: string;
  hours: string;
}) {
  // Nomes longos encolhem para caber em até três linhas.
  const nameSize = name.length > 44 ? 60 : name.length > 34 ? 72 : name.length > 22 ? 88 : 108;
  const addressSize = address.length > 34 ? 36 : 44;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 60,
        padding: "220px 90px 300px",
        background: "#15603a",
        color: "#ffffff",
        textAlign: "center",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 36 }}>
        <div
          style={{
            width: 120,
            height: 120,
            borderRadius: 60,
            background: "rgba(255,255,255,0.14)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg
            width="64"
            height="64"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="6" cy="6" r="3" />
            <path d="M8.12 8.12 12 12" />
            <path d="M20 4 8.12 15.88" />
            <circle cx="6" cy="18" r="3" />
            <path d="M14.8 14.8 20 20" />
          </svg>
        </div>
        <div style={{ fontSize: 38, fontWeight: 600, letterSpacing: 8, textTransform: "uppercase", opacity: 0.8 }}>
          Agende pelo celular
        </div>
        <div style={{ fontSize: nameSize, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>{name}</div>
      </div>

      <div
        style={{
          display: "flex",
          background: "#ffffff",
          borderRadius: 48,
          padding: 36,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qrDataUrl} width={580} height={580} alt="" />
      </div>

      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
        <div style={{ fontSize: 46, fontWeight: 600 }}>Aponte a câmera para o QR Code</div>
        <div style={{ fontSize: addressSize, opacity: 0.8 }}>{address}</div>
        {hours && <div style={{ fontSize: 32, opacity: 0.65, marginTop: 10 }}>{hours}</div>}
      </div>
    </div>
  );
}
