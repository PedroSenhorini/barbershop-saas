import { ImageResponse } from "next/og";
import { getStaffContext } from "@/lib/auth";
import { summarizeHours } from "@/lib/hours";
import { qrSvg } from "@/lib/qr";
import { getSiteUrl } from "@/lib/site-url";
import { STORY_SIZE, StoryCard } from "@/lib/story-card";

/** Imagem 1080x1920 (status e stories) com o QR de agendamento da própria barbearia. */
export async function GET() {
  const ctx = await getStaffContext();
  if (!ctx) return new Response("Sessão expirada", { status: 401 });
  const { barbershop } = ctx;

  try {
    const bookingUrl = `${await getSiteUrl()}/${barbershop.slug}`;
    const svg = await qrSvg(`${bookingUrl}?origem=cartaz`);
    const qrDataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

    return new ImageResponse(
      (
        <StoryCard
          name={barbershop.name}
          qrDataUrl={qrDataUrl}
          address={bookingUrl.replace(/^https?:\/\//, "")}
          hours={summarizeHours(barbershop.weekly_hours)}
        />
      ),
      { ...STORY_SIZE, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("[divulgar/imagem] falha ao gerar a imagem:", err);
    return new Response("Não foi possível gerar a imagem", { status: 500 });
  }
}
