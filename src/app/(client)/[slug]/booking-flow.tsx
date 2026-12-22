"use client";

import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  Bell,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Link as LinkIcon,
  Clock,
  Hourglass,
  Loader2,
  MessageCircle,
  Scissors,
  User,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Honeypot, Turnstile, turnstileEnabled } from "@/components/anti-spam";
import { Photo } from "@/components/photo";
import { photoUrl } from "@/lib/photos";
import { cn } from "@/lib/utils";
import { formatCurrency, formatDuration, initials, maskPhone } from "@/lib/format";
import { formatDayLong, formatDayShort } from "@/lib/time";
import { customerNoticeMessage, whatsAppLink, whatsAppShareLink } from "@/lib/whatsapp";
import type { BookableBarber, BookingDeposit, Slot } from "@/lib/availability";
import { depthFromHistory, stepFromHistory, type BookingHistoryState, type BookingStep as Step } from "@/lib/booking-steps";
import type { Service } from "@/lib/supabase/types";
import { DepositBlock } from "../deposit-block";
import { createAppointment, getSlots } from "./actions";
import { ShopAbout, ShopHero, type ShowcaseShop } from "./shop-showcase";

type PublicBarbershop = ShowcaseShop & {
  id: string;
  slug: string;
  active: boolean;
};

const MAX_NAME = 80;
const SAVED_CUSTOMER_KEY = "barbearia:cliente";

function readSavedCustomer(): { name: string; phone: string } {
  try {
    if (typeof window === "undefined") return { name: "", phone: "" };
    const raw = window.localStorage.getItem(SAVED_CUSTOMER_KEY);
    return raw ? JSON.parse(raw) : { name: "", phone: "" };
  } catch {
    return { name: "", phone: "" };
  }
}

export function BookingFlow({
  barbershop,
  services,
  barbers,
  days,
  todayIso,
  source = null,
}: {
  barbershop: PublicBarbershop;
  services: Service[];
  barbers: BookableBarber[];
  days: { iso: string; open: boolean }[];
  todayIso: string;
  /** Origem do link (?origem=instagram), para o relatório de canais. */
  source?: string | null;
}) {
  const hasBarberChoice = barbers.length > 1;
  const steps: Step[] = hasBarberChoice
    ? ["service", "barber", "datetime", "details"]
    : ["service", "datetime", "details"];

  const [step, setStep] = useState<Step>("service");
  const [service, setService] = useState<Service | null>(null);
  const [barberId, setBarberId] = useState<string | null>(null);
  // null em barberId também significa "qualquer um"; só destacamos depois de
  // uma escolha real, senão parece pré-selecionado e o cliente fica esperando
  // um botão de avançar que não existe.
  const [barberPicked, setBarberPicked] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const honeypotRef = useRef<HTMLInputElement>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileKey, setTurnstileKey] = useState(0);
  const [dateIso, setDateIso] = useState<string | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [customer, setCustomer] = useState(readSavedCustomer);
  const [assignedBarberId, setAssignedBarberId] = useState<string | null>(null);
  const [publicToken, setPublicToken] = useState<string | null>(null);
  // Sinal contra falta: só vem preenchido para quem já faltou (ver lib/deposit.ts).
  const [deposit, setDeposit] = useState<BookingDeposit | null>(null);
  const [loadingSlots, startLoadingSlots] = useTransition();
  const [saving, startSaving] = useTransition();

  const selectedBarber = barbers.find((b) => b.id === (barberId ?? assignedBarberId));

  // Voltar do celular (ou do navegador): anda uma etapa, sem sair da página.
  const onHistoryMove = useEffectEvent((state: unknown) => {
    setStep(stepFromHistory(state, step, { service: !!service, date: !!dateIso, slot: !!slot }));
  });
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => onHistoryMove(event.state);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Recarregou no meio do caminho: as escolhas sumiram, então as etapas antigas
  // saem do caminho do voltar. O ref evita repetir no modo estrito do React.
  const rewoundOnLoad = useRef(false);
  useEffect(() => {
    if (rewoundOnLoad.current) return;
    rewoundOnLoad.current = true;
    rewindHistory();
  }, []);

  // Horário reservado: o voltar passa a sair da página, não reabre o formulário.
  useEffect(() => {
    if (step === "success") rewindHistory();
  }, [step]);

  function advance(next: Step) {
    const state: BookingHistoryState = {
      bookingStep: next,
      bookingDepth: depthFromHistory(window.history.state) + 1,
    };
    window.history.pushState(state, "");
    window.scrollTo({ top: 0, behavior: "instant" });
    setStep(next);
  }

  function loadSlots(nextDate: string, forService: Service, forBarber: string | null) {
    setDateIso(nextDate);
    setSlot(null);
    setSlots([]);
    startLoadingSlots(async () => {
      const result = await getSlots(barbershop.id, forService.id, forBarber, nextDate);
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      setSlots(result.slots);
    });
  }

  function goToDatetime(forService: Service, forBarber: string | null) {
    advance("datetime");
    const firstOpen = days.find((d) => d.open);
    if (firstOpen) loadSlots(dateIso ?? firstOpen.iso, forService, forBarber);
  }

  function pickService(next: Service) {
    setService(next);
    if (hasBarberChoice) advance("barber");
    else goToDatetime(next, null);
  }

  function pickBarber(next: string | null) {
    setBarberId(next);
    setBarberPicked(true);
    if (service) goToDatetime(service, next);
  }

  function goBack() {
    if (depthFromHistory(window.history.state) > 0) {
      window.history.back();
      return;
    }
    const index = steps.indexOf(step);
    if (index > 0) setStep(steps[index - 1]);
  }

  function confirm() {
    if (!service || !slot) return;
    startSaving(async () => {
      const result = await createAppointment({
        barbershopId: barbershop.id,
        serviceId: service.id,
        barberId,
        scheduledAt: slot.iso,
        customerName: customer.name,
        customerPhone: customer.phone,
        website: honeypotRef.current?.value ?? "",
        turnstileToken,
        source,
      });

      if ("error" in result) {
        toast.error(result.error);
        // O token do Turnstile vale um envio só: pede outro.
        setTurnstileToken(null);
        setTurnstileKey((k) => k + 1);
        if (dateIso) loadSlots(dateIso, service, barberId);
        if (step === "details") goBack();
        setStep("datetime");
        return;
      }

      try {
        window.localStorage.setItem(SAVED_CUSTOMER_KEY, JSON.stringify(customer));
      } catch {
        // Sem localStorage (aba anônima): só não lembramos os dados da próxima vez.
      }
      setAssignedBarberId(result.barberId);
      setPublicToken(result.publicToken);
      setDeposit(result.deposit);
      // Pixel da Meta (se a barbearia configurou): conta o agendamento.
      (window as { fbq?: (...args: unknown[]) => void }).fbq?.("track", "Schedule");
      setStep("success");
    });
  }

  if (!barbershop.active) {
    return (
      <div className="flex flex-1 flex-col">
        <ShopHeader barbershop={barbershop} />
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
          <p className="text-muted-foreground">
            O agendamento online está pausado no momento.
          </p>
          {barbershop.phone && (
            <a
              href={whatsAppLink(barbershop.phone, "Olá! Gostaria de agendar um horário.")}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants({ size: "lg" }), "h-12 gap-2 px-6")}
            >
              <MessageCircle className="size-5" />
              Chamar no WhatsApp
            </a>
          )}
        </div>
      </div>
    );
  }

  const stepIndex = steps.indexOf(step);
  const nameLength = customer.name.trim().length;
  const nameError =
    nameLength < 2 ? "Digite seu nome." : nameLength > MAX_NAME ? "Nome muito longo. Use só nome e sobrenome." : null;
  const phoneError = [10, 11].includes(customer.phone.replace(/\D/g, "").length)
    ? null
    : "Digite o WhatsApp com DDD, ex.: (11) 91234-5678.";

  return (
    // data-booking-flow: globals.css desliga o "puxar para atualizar" aqui.
    <div data-booking-flow className="flex flex-1 flex-col">
      {step === "service" ? (
        <ShopHeader barbershop={barbershop} />
      ) : step !== "success" ? (
        <header className="sticky top-0 z-10 flex items-center gap-2 border-b bg-background/95 px-3 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] backdrop-blur">
          <Button variant="ghost" size="icon-lg" onClick={goBack} aria-label="Voltar">
            <ChevronLeft className="size-5" />
          </Button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-muted-foreground">{barbershop.name}</p>
            <p className="font-semibold leading-tight">{stepTitle(step)}</p>
          </div>
        </header>
      ) : null}

      {step !== "success" && (
        <div className="flex gap-1.5 px-5 pt-4" aria-hidden>
          {steps.map((s, i) => (
            <div
              key={s}
              className={cn(
                "h-1 flex-1 rounded-full bg-muted",
                i <= stepIndex && "bg-primary",
              )}
            />
          ))}
        </div>
      )}

      <div className="flex flex-1 flex-col p-5">
        {step === "service" && (
          <div className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Escolha o serviço</h2>
            {services.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Nenhum serviço disponível no momento.
              </p>
            )}
            {services.map((s) => (
              <button
                key={s.id}
                onClick={() => pickService(s)}
                className="flex w-full items-center gap-4 rounded-xl border bg-card p-4 text-left transition hover:border-primary active:scale-[0.98]"
              >
                <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Scissors className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 font-medium wrap-anywhere">{s.name}</p>
                    <p className="shrink-0 font-semibold tabular-nums">{formatCurrency(s.price)}</p>
                  </div>
                  {s.description && (
                    <p className="text-sm text-muted-foreground wrap-anywhere">
                      {s.description}
                    </p>
                  )}
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="size-3" />
                    {formatDuration(s.duration_minutes)}
                  </p>
                </div>
              </button>
            ))}
            <ShopAbout shop={barbershop} barbers={barbers} />
            <ExtraLinks slug={barbershop.slug} />
          </div>
        )}

        {step === "barber" && (
          <div className="flex flex-col gap-3">
            <ChoiceButton
              selected={barberPicked && barberId === null}
              onClick={() => pickBarber(null)}
              icon={<Users className="size-5" />}
              title="Qualquer profissional"
              subtitle="Mais horários disponíveis"
            />
            {barbers.map((b) => (
              <ChoiceButton
                key={b.id}
                selected={barberId === b.id}
                onClick={() => pickBarber(b.id)}
                icon={
                  <Photo src={photoUrl(b.avatar_url)} alt="" className="size-full text-sm font-semibold">
                    {initials(b.full_name)}
                  </Photo>
                }
                title={b.full_name}
              />
            ))}
          </div>
        )}

        {step === "datetime" && service && (
          <div className="flex flex-col gap-5">
            <div className="-mx-5 flex gap-2 overflow-x-auto overscroll-x-contain px-5 pb-1 [scrollbar-width:none]">
              {days.map((d) => {
                const label = formatDayShort(d.iso);
                const selected = d.iso === dateIso;
                return (
                  <button
                    key={d.iso}
                    disabled={!d.open}
                    onClick={() => loadSlots(d.iso, service, barberId)}
                    className={cn(
                      "flex w-16 shrink-0 flex-col items-center rounded-xl border py-2.5 transition active:scale-[0.97]",
                      selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-card hover:border-primary",
                      !d.open && "cursor-not-allowed opacity-40",
                    )}
                  >
                    <span className="text-xs capitalize">
                      {d.iso === todayIso ? "hoje" : label.weekday}
                    </span>
                    <span className="text-xl font-semibold">{label.day}</span>
                    <span className="text-xs">{d.open ? label.month : "fechado"}</span>
                  </button>
                );
              })}
            </div>

            {dateIso && (
              <div>
                <p className="mb-3 text-sm font-medium text-muted-foreground first-letter:uppercase">
                  {formatDayLong(dateIso)}
                </p>
                {loadingSlots ? (
                  <div className="grid grid-cols-4 gap-2" aria-busy="true" aria-label="Buscando horários">
                    {Array.from({ length: 12 }, (_, i) => (
                      <Skeleton key={i} className="h-11 rounded-lg" />
                    ))}
                  </div>
                ) : slots.length === 0 ? (
                  <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                    Sem horários livres nesse dia. Tente outro dia ou{" "}
                    <Link href={`/${barbershop.slug}/espera`} className="font-medium text-foreground underline underline-offset-2">
                      entre na lista de espera
                    </Link>
                    .
                  </p>
                ) : (
                  <div className="grid grid-cols-4 gap-2">
                    {slots.map((s) => (
                      <button
                        key={s.iso}
                        onClick={() => {
                          setSlot(s);
                          advance("details");
                        }}
                        className={cn(
                          "h-11 rounded-lg border text-base font-medium transition hover:border-primary active:scale-[0.97] md:text-sm",
                          slot?.iso === s.iso && "border-primary bg-primary text-primary-foreground",
                        )}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {step === "details" && service && slot && dateIso && (
          <form
            className="relative flex flex-1 flex-col gap-5"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              // Botão sempre ativo: um botão cinza sem explicação parecia travado.
              if (nameError || phoneError) {
                setShowErrors(true);
                return;
              }
              if (turnstileEnabled && !turnstileToken) {
                toast.info("Aguarde a verificação de segurança terminar.");
                return;
              }
              confirm();
            }}
          >
            <Summary
              service={service}
              dateIso={dateIso}
              timeLabel={slot.label}
              barberName={barbers.find((b) => b.id === barberId)?.full_name}
            />

            <div className="space-y-1.5">
              <Label htmlFor="name">Seu nome</Label>
              <Input
                id="name"
                autoComplete="name"
                enterKeyHint="next"
                maxLength={MAX_NAME}
                className="h-12 text-base"
                value={customer.name}
                onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                placeholder="Como podemos te chamar?"
                aria-invalid={showErrors && !!nameError}
              />
              {showErrors && nameError && <p className="text-sm text-destructive">{nameError}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">WhatsApp</Label>
              <Input
                id="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                enterKeyHint="done"
                className="h-12 text-base"
                value={maskPhone(customer.phone)}
                onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                placeholder="(11) 91234-5678"
                aria-invalid={showErrors && !!phoneError}
              />
              {showErrors && phoneError ? (
                <p className="text-sm text-destructive">{phoneError}</p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  A barbearia vai confirmar seu horário por aqui.
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                <a href="/privacidade" target="_blank" rel="noreferrer" className="underline underline-offset-2">
                  Como usamos seus dados
                </a>
              </p>
            </div>

            <Honeypot inputRef={honeypotRef} />
            <Turnstile key={turnstileKey} onToken={setTurnstileToken} />

            <StickyAction>
              <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={saving}>
                {saving ? <Loader2 className="size-5 animate-spin" /> : "Confirmar agendamento"}
              </Button>
            </StickyAction>
          </form>
        )}

        {step === "success" && service && slot && dateIso && (
          <div className="flex flex-1 flex-col items-center gap-6 pt-10 text-center">
            <CheckCircle2 className="size-16 text-primary" />
            <div className="space-y-1">
              <p className="text-xl font-semibold">Horário reservado!</p>
              <p className="text-sm text-muted-foreground">
                A {barbershop.name} vai confirmar pelo WhatsApp.
              </p>
            </div>
            <div className="w-full text-left">
              <Summary
                service={service}
                dateIso={dateIso}
                timeLabel={slot.label}
                barberName={selectedBarber?.full_name}
              />
            </div>
            {deposit && (
              <DepositBlock
                amount={deposit.amount}
                pixKey={deposit.pixKey}
                barbershopPhone={barbershop.phone}
                customerName={customer.name}
              />
            )}
            {publicToken && <PersonalLink token={publicToken} />}
            {publicToken && (
              <a
                href={`/h/${publicToken}/calendario`}
                className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 w-full gap-2 text-base")}
              >
                <CalendarPlus className="size-5" />
                Adicionar à agenda do celular
              </a>
            )}
            <Button
              variant="ghost"
              onClick={() => {
                rewindHistory();
                setSlot(null);
                setDateIso(null);
                setBarberId(null);
                setBarberPicked(false);
                setAssignedBarberId(null);
                setPublicToken(null);
                setDeposit(null);
                setStep("service");
              }}
            >
              Fazer outro agendamento
            </Button>
            {barbershop.phone && (
              <StickyAction>
                <a
                  href={whatsAppLink(
                    barbershop.phone,
                    customerNoticeMessage({
                      customerName: customer.name,
                      serviceName: service.name,
                      dayLabel: formatDayLong(dateIso),
                      timeLabel: slot.label,
                      barbershopName: barbershop.name,
                      barberName: selectedBarber?.full_name,
                    }),
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(buttonVariants({ size: "lg" }), "h-12 w-full gap-2 text-base")}
                >
                  <MessageCircle className="size-5" />
                  Falar com a barbearia no WhatsApp
                </a>
              </StickyAction>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Volta à primeira entrada do agendamento no histórico, sem sair da página. */
function rewindHistory() {
  const depth = depthFromHistory(window.history.state);
  if (depth > 0) window.history.go(-depth);
}

/**
 * Ação principal da etapa. No celular fica presa ao rodapé (acima da área
 * segura do iPhone) enquanto a página rola; no computador, volta ao fluxo.
 * Vai como último filho do conteúdo, então nunca cobre nada no fim da página.
 */
function StickyAction({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-5 -mb-5 mt-auto w-[calc(100%+2.5rem)] border-t bg-background/95 px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur md:static md:mx-0 md:mb-0 md:w-full md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
      {children}
    </div>
  );
}

/** Link pessoal do horário (/h/token): confirmar, avisar que está a caminho ou cancelar. */
function PersonalLink({ token }: { token: string }) {
  const url = `${window.location.origin}/h/${token}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copiado");
    } catch {
      toast.info(url, { description: "Copie o link acima" });
    }
  }

  return (
    <div className="w-full space-y-3 rounded-xl border bg-card p-4 text-left">
      <div className="space-y-1">
        <p className="flex items-center gap-2 font-medium">
          <LinkIcon className="size-4" />
          Seu link do horário
        </p>
        <p className="text-sm text-muted-foreground">
          Guarde este link para confirmar presença, avisar que está a caminho ou cancelar.
        </p>
      </div>
      <a href={url} className="block truncate rounded-lg bg-muted px-3 py-3 text-sm font-medium underline-offset-2 hover:underline">
        {url.replace(/^https?:\/\//, "")}
      </a>
      <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
        <Button variant="outline" className="h-11 gap-1.5" onClick={copy}>
          <Copy className="size-4" />
          Copiar
        </Button>
        <a
          href={whatsAppShareLink(`Meu horário na barbearia: ${url}`)}
          target="_blank"
          rel="noreferrer"
          className={cn(buttonVariants({ variant: "outline" }), "h-11 gap-1.5")}
        >
          <MessageCircle className="size-4" />
          Salvar no WhatsApp
        </a>
      </div>
    </div>
  );
}

function ShopHeader({ barbershop }: { barbershop: PublicBarbershop }) {
  return <ShopHero shop={barbershop} />;
}

/** Atalhos para quem não vai agendar agora: lista de espera e cadastro de novidades. */
function ExtraLinks({ slug }: { slug: string }) {
  const item =
    "flex items-center gap-3 rounded-xl border border-dashed px-4 py-3 text-sm transition hover:border-primary active:scale-[0.99]";
  return (
    <div className="mt-4 grid gap-2">
      <Link href={`/${slug}/espera`} className={item}>
        <Hourglass className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="font-medium">Sem horário que sirva?</span>{" "}
          <span className="text-muted-foreground">Entre na lista de espera.</span>
        </span>
        <ChevronRight className="size-4 text-muted-foreground" />
      </Link>
      <Link href={`/${slug}/cadastro`} className={item}>
        <Bell className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="font-medium">Receba novidades</span>{" "}
          <span className="text-muted-foreground">e promoções da barbearia.</span>
        </span>
        <ChevronRight className="size-4 text-muted-foreground" />
      </Link>
    </div>
  );
}

function ChoiceButton({
  selected,
  onClick,
  icon,
  title,
  subtitle,
}: {
  selected: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-4 rounded-xl border bg-card p-4 text-left transition hover:border-primary active:scale-[0.99]",
        selected && "border-primary",
      )}
    >
      <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-primary">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {/* Tocar já avança: a seta deixa claro que não há botão "Continuar". */}
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
    </button>
  );
}

function Summary({
  service,
  dateIso,
  timeLabel,
  barberName,
}: {
  service: Service;
  dateIso: string;
  timeLabel: string;
  barberName?: string;
}) {
  return (
    <div className="space-y-2 rounded-xl border bg-muted/40 p-4 text-sm">
      <div className="flex justify-between gap-2">
        <p className="min-w-0 font-medium wrap-anywhere">{service.name}</p>
        <p className="shrink-0 font-semibold">{formatCurrency(service.price)}</p>
      </div>
      <p className="flex items-center gap-2 text-muted-foreground">
        <Clock className="size-4" />
        {/* span: first-letter não vale num elemento flex; como item do flex ele vira bloco. */}
        <span className="first-letter:uppercase">
          {formatDayLong(dateIso)}, às {timeLabel}
        </span>
      </p>
      {barberName && (
        <p className="flex items-center gap-2 text-muted-foreground">
          <User className="size-4" />
          com {barberName}
        </p>
      )}
    </div>
  );
}

function stepTitle(step: Step) {
  switch (step) {
    case "service":
      return "Escolha o serviço";
    case "barber":
      return "Com quem?";
    case "datetime":
      return "Dia e horário";
    case "details":
      return "Seus dados";
    case "success":
      return "Tudo certo!";
  }
}
