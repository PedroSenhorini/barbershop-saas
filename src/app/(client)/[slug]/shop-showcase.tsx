import { AtSign, Clock, MapPin, MessageCircle, Navigation, Scissors } from "lucide-react";
import { Photo } from "@/components/photo";
import { photoUrl } from "@/lib/photos";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import type { OpenStatus, ScheduleLine } from "@/lib/hours";
import { whatsAppLink } from "@/lib/whatsapp";

/**
 * Vitrine da página pública: cabeçalho com a situação da barbearia e atalhos
 * de 1 toque, e a seção "Sobre" (equipe, texto do dono e horário). Só
 * apresentação: os dados chegam prontos do servidor.
 */

export type ShowcaseShop = {
  name: string;
  phone: string | null;
  address: string | null;
  instagram?: string | null;
  about?: string | null;
  logoUrl: string | null;
  status: OpenStatus;
  schedule: ScheduleLine[];
};

/** Pesquisa no Google Maps pelo endereço (abre o app de mapas no celular). */
function mapsUrl(address: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

/** Instagram digitado como "@fulano" ou com URL: fica só o usuário. */
function instagramUser(value: string) {
  return value.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?#].*$/, "");
}

const ACTION =
  "inline-flex h-11 items-center gap-2 rounded-full bg-primary-foreground/15 px-4 text-sm font-medium transition hover:bg-primary-foreground/25 active:scale-[0.97] dark:bg-foreground/10 dark:hover:bg-foreground/15";

export function ShopHero({ shop }: { shop: ShowcaseShop }) {
  const instagram = shop.instagram ? instagramUser(shop.instagram) : null;
  return (
    <header className="space-y-4 border-b bg-primary px-5 pb-6 pt-[calc(2rem+env(safe-area-inset-top))] text-primary-foreground dark:bg-card dark:text-card-foreground">
      <div className="flex items-center gap-3">
        <Photo
          src={shop.logoUrl}
          alt=""
          className={cn(
            "bg-primary-foreground/15 dark:bg-foreground/10",
            shop.logoUrl ? "size-16 rounded-2xl" : "size-12 rounded-full",
          )}
        >
          <Scissors className="size-6" />
        </Photo>
        <div className="min-w-0 space-y-1.5">
          <h1 className="text-2xl font-semibold leading-tight text-balance">{shop.name}</h1>
          <p
            className="inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/15 px-2.5 py-1 text-xs font-medium dark:bg-foreground/10"
            role="status"
          >
            <span
              aria-hidden
              className={cn("size-2 rounded-full", shop.status.open ? "bg-emerald-300 dark:bg-emerald-400" : "bg-amber-300")}
            />
            {shop.status.text}
          </p>
        </div>
      </div>

      {shop.address && (
        <p className="flex items-start gap-1.5 text-sm opacity-85">
          <MapPin className="mt-0.5 size-3.5 shrink-0" />
          {shop.address}
        </p>
      )}

      {(shop.phone || shop.address || instagram) && (
        <div className="flex flex-wrap gap-2">
          {shop.phone && (
            <a
              href={whatsAppLink(shop.phone, "Olá! Gostaria de agendar um horário.")}
              target="_blank"
              rel="noreferrer"
              className={ACTION}
            >
              <MessageCircle className="size-4" />
              WhatsApp
            </a>
          )}
          {shop.address && (
            <a href={mapsUrl(shop.address)} target="_blank" rel="noreferrer" className={ACTION}>
              <Navigation className="size-4" />
              Como chegar
            </a>
          )}
          {instagram && (
            <a href={`https://instagram.com/${encodeURIComponent(instagram)}`} target="_blank" rel="noreferrer" className={ACTION}>
              <AtSign className="size-4" />
              Instagram
            </a>
          )}
        </div>
      )}
    </header>
  );
}

/** Equipe, texto do dono e horário dia a dia; vem depois dos serviços. */
export function ShopAbout({
  shop,
  barbers,
}: {
  shop: Pick<ShowcaseShop, "about" | "schedule" | "status">;
  barbers: { id: string; full_name: string; avatar_url: string | null }[];
}) {
  return (
    <section className="mt-8 space-y-6 border-t pt-6" aria-labelledby="sobre-titulo">
      <h2 id="sobre-titulo" className="text-lg font-semibold">
        Sobre a barbearia
      </h2>

      {shop.about && <p className="whitespace-pre-line text-sm text-muted-foreground">{shop.about}</p>}

      {/* Um barbeiro só: aparece quando há foto; sem ela, seria só uma inicial solta. */}
      {(barbers.length > 1 || barbers.some((b) => photoUrl(b.avatar_url))) && (
        <div className="space-y-3">
          <h3 className="text-sm font-medium">Quem atende</h3>
          <ul className="-mx-5 flex gap-4 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {barbers.map((b) => (
              <li key={b.id} className="flex w-16 shrink-0 flex-col items-center gap-1.5 text-center">
                <Photo
                  src={photoUrl(b.avatar_url)}
                  alt=""
                  className="size-14 rounded-full bg-primary/10 text-sm font-semibold text-primary"
                >
                  {initials(b.full_name)}
                </Photo>
                <span className="w-full truncate text-xs">{b.full_name.split(" ")[0]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <Clock className="size-4 text-muted-foreground" />
          Horário de funcionamento
        </h3>
        <ul className="divide-y rounded-xl border bg-card text-sm">
          {shop.schedule.map((line) => (
            <li
              key={line.name}
              className={cn("flex items-center justify-between gap-3 px-4 py-2.5", line.today && "bg-primary/5 font-medium")}
            >
              <span className="flex items-center gap-2">
                {line.name}
                {line.today && (
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">hoje</span>
                )}
              </span>
              <span className="text-right">
                <span className={cn("block tabular-nums", line.text === "Fechado" && "text-muted-foreground")}>{line.text}</span>
                {line.lunch && <span className="block text-xs font-normal text-muted-foreground">{line.lunch}</span>}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
