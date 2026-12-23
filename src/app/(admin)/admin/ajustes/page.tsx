import { after } from "next/server";
import Link from "next/link";
import { Scissors } from "lucide-react";
import { PhotoPicker } from "@/components/photo-picker";
import { requireOwnerPage } from "@/lib/auth";
import { photoUrl } from "@/lib/photos";
import { refreshConnection, watchConnection } from "@/lib/agent/connection-health";
import { getConnection } from "@/lib/agent/store";
import { evolutionConfigured } from "@/lib/evolution";
import { getSiteUrl } from "@/lib/site-url";
import { SettingsForm } from "./settings-form";
import { ShareLinkSection } from "./share-link-section";
import { WhatsAppSection } from "./whatsapp-section";

export default async function SettingsPage() {
  const { barbershop } = await requireOwnerPage();
  const [siteUrl, whatsapp] = await Promise.all([
    getSiteUrl(),
    getConnection(barbershop.id).then((c) => (c ? refreshConnection(c) : null)),
  ]);
  const connection = whatsapp?.connection;
  if (connection) after(() => watchConnection(connection));

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 p-4 md:p-6">
      <div>
        <h1 className="text-xl font-semibold">Ajustes</h1>
        <p className="text-sm text-muted-foreground">
          Dados da barbearia e horário de funcionamento.
        </p>
      </div>
      <ShareLinkSection bookingUrl={`${siteUrl}/${barbershop.slug}`} barbershopName={barbershop.name} />
      <WhatsAppSection
        configured={evolutionConfigured()}
        serverDown={whatsapp?.problem === "servidor"}
        initial={{
          status: connection?.status ?? "desconectado",
          phone: connection?.phone ?? null,
          agentEnabled: connection?.agent_enabled ?? false,
        }}
      />
      <section className="space-y-3 rounded-xl border bg-card p-4">
        <div>
          <h2 className="font-semibold">Logo</h2>
          <p className="text-sm text-muted-foreground">
            Aparece no topo da sua página e na prévia do link no WhatsApp. As fotos dos barbeiros ficam em{" "}
            <Link href="/admin/equipe" className="font-medium text-foreground underline underline-offset-2">
              Equipe
            </Link>
            .
          </p>
        </div>
        <PhotoPicker
          target={{ kind: "logo" }}
          src={photoUrl(barbershop.logo_path)}
          name="da barbearia"
          photoClassName="size-16 rounded-2xl border bg-muted text-muted-foreground"
        >
          <Scissors className="size-6" />
        </PhotoPicker>
      </section>
      <SettingsForm barbershop={barbershop} siteUrl={siteUrl} />
    </div>
  );
}
