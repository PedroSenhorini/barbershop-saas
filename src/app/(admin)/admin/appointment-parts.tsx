"use client";

import { useState, useTransition } from "react";
import {
  Banknote,
  Car,
  Check,
  CreditCard,
  Crown,
  HandCoins,
  MessageCircle,
  MoreVertical,
  Package,
  Play,
  QrCode,
} from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { markDepositPaid } from "./actions";
import { formatCurrency, maskPhone } from "@/lib/format";
import { formatDayLong, formatTime } from "@/lib/time";
import {
  confirmationMessage,
  declineMessage,
  reminderMessage,
  whatsAppLink,
} from "@/lib/whatsapp";
import { FINISH_METHODS, PAYMENT_LABEL, paidAmount, parseMoney, type FinishMethod } from "@/lib/finance";
import type {
  AppointmentStatus,
  AppointmentWithRelations,
  PaymentMethod,
} from "@/lib/supabase/types";

/**
 * Peças compartilhadas entre a lista e o quadro da agenda: rótulos de status,
 * selo de resposta do cliente, botão do próximo passo e menu de ações.
 */

export type ShopInfo = {
  id: string;
  name: string;
  timezone: string;
  siteUrl: string;
  /** WhatsApp da barbearia conectado: confirmar já avisa o cliente sozinho. */
  whatsappAuto?: boolean;
};

export type Payment = { method: FinishMethod; amount: number };

export type ChangeStatus = (
  a: AppointmentWithRelations,
  status: AppointmentStatus,
  // packageId: finalizar pagando com uma sessão do pacote do cliente.
  options?: { silent?: boolean; payment?: Payment; packageId?: string },
) => void;

// Em lib/ para páginas do servidor (ex.: ficha do cliente) também usarem:
// constantes exportadas de um arquivo "use client" não chegam ao servidor.
export { STATUS_LABEL, STATUS_STYLE } from "@/lib/appointment-status";

export const INACTIVE: AppointmentStatus[] = ["cancelado", "faltou"];

export function customerLink(a: AppointmentWithRelations, shop: ShopInfo) {
  return `${shop.siteUrl}/h/${a.public_token}`;
}

/** WhatsApp com a confirmação ou a recusa já escrita. null se o cliente não deixou telefone. */
export function manualNoticeLink(a: AppointmentWithRelations, shop: ShopInfo, dateIso: string, status: AppointmentStatus) {
  if (!hasPhone(a)) return null;
  const message = messageFor(a, shop, dateIso);
  return whatsAppLink(a.customer_phone, status === "cancelado" ? declineMessage(message) : confirmationMessage(message));
}

function messageFor(a: AppointmentWithRelations, shop: ShopInfo, dateIso: string) {
  return {
    customerName: a.customer_name,
    serviceName: a.service?.name ?? "seu atendimento",
    dayLabel: formatDayLong(dateIso),
    timeLabel: formatTime(a.scheduled_at, shop.timezone),
    barbershopName: shop.name,
    barberName: a.barber?.full_name,
    customerLink: customerLink(a, shop),
  };
}

function hasPhone(a: AppointmentWithRelations) {
  return a.customer_phone.length >= 10;
}

/** O que o cliente respondeu pelo link, enquanto isso importa. */
export function CustomerSignal({ a }: { a: AppointmentWithRelations }) {
  if (a.status === "a_caminho") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 dark:text-indigo-400">
        <Car className="size-3.5" /> Cliente a caminho
      </span>
    );
  }
  if (a.status !== "confirmado") return null;
  return a.customer_confirmed_at ? (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
      <Check className="size-3.5" /> Cliente confirmou presença
    </span>
  ) : (
    <span className="text-xs text-muted-foreground">Cliente ainda não confirmou</span>
  );
}

/**
 * Sinal contra falta (Pix manual): pendente até a equipe confirmar o comprovante.
 * Some quando o agendamento já acabou sem atendimento (cancelado ou faltou).
 */
export function DepositTag({ a }: { a: AppointmentWithRelations }) {
  const [pending, startPending] = useTransition();
  const amount = Number(a.deposit_amount ?? 0);
  if (!(amount > 0) || INACTIVE.includes(a.status)) return null;

  if (a.deposit_paid_at) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
        <Check className="size-3.5" /> Sinal pago · {formatCurrency(amount)}
      </span>
    );
  }
  if (a.status === "finalizado") return null;

  function markPaid() {
    startPending(async () => {
      const result = await markDepositPaid(a.id);
      if ("error" in result) toast.error(result.error);
      else toast.success("Sinal marcado como recebido");
    });
  }

  return (
    <span className="flex flex-wrap items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-400">
      <span className="inline-flex items-center gap-1">
        <Banknote className="size-3.5" /> Sinal {formatCurrency(amount)} pendente
      </span>
      <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={pending} onClick={markPaid}>
        Sinal recebido
      </Button>
    </span>
  );
}

/** Botão principal: o próximo passo natural do atendimento. */
export function NextStepButton({
  a,
  shop,
  dateIso,
  onChangeStatus,
  className,
}: {
  a: AppointmentWithRelations;
  shop: ShopInfo;
  dateIso: string;
  onChangeStatus: ChangeStatus;
  className?: string;
}) {
  if (a.status === "solicitado") {
    if (hasPhone(a) && shop.whatsappAuto) {
      return (
        <Button className={cn("h-9 gap-1.5", className)} onClick={() => onChangeStatus(a, "confirmado")}>
          <MessageCircle className="size-4" />
          Confirmar e avisar no WhatsApp
        </Button>
      );
    }
    return hasPhone(a) ? (
      <a
        href={whatsAppLink(a.customer_phone, confirmationMessage(messageFor(a, shop, dateIso)))}
        target="_blank"
        rel="noreferrer"
        onClick={() => onChangeStatus(a, "confirmado")}
        className={cn(buttonVariants(), "h-9 gap-1.5", className)}
      >
        <MessageCircle className="size-4" />
        Confirmar no WhatsApp
      </a>
    ) : (
      <Button className={cn("h-9 gap-1.5", className)} onClick={() => onChangeStatus(a, "confirmado")}>
        <Check className="size-4" />
        Confirmar
      </Button>
    );
  }
  if (a.status === "confirmado" || a.status === "a_caminho") {
    return (
      <Button
        variant={a.status === "a_caminho" ? "default" : "outline"}
        className={cn("h-9 gap-1.5", className)}
        onClick={() => onChangeStatus(a, "em_andamento")}
      >
        <Play className="size-4" />
        Começar atendimento
      </Button>
    );
  }
  if (a.status === "em_andamento") {
    return <FinishButton a={a} onChangeStatus={onChangeStatus} className={className} />;
  }
  return null;
}

const PAYMENT_ICON: Record<PaymentMethod, React.ReactNode> = {
  dinheiro: <Banknote className="size-5" />,
  pix: <QrCode className="size-5" />,
  cartao: <CreditCard className="size-5" />,
  fiado: <HandCoins className="size-5" />,
  plano: <Crown className="size-5" />,
  pacote: <Package className="size-5" />,
};

/** Finalizar pergunta como o cliente pagou: é o que alimenta o caixa do dia. */
function FinishButton({
  a,
  onChangeStatus,
  className,
}: {
  a: AppointmentWithRelations;
  onChangeStatus: ChangeStatus;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const price = Number(a.service?.price ?? 0);
  const [amount, setAmount] = useState(price.toFixed(2).replace(".", ","));
  const parsed = parseMoney(amount);
  // Cliente com pacote utilizável neste serviço: aparece a opção "Pacote" (a página da agenda decide).
  const pkg = a.package_option ?? null;
  const methods: PaymentMethod[] = pkg ? [...FINISH_METHODS, "pacote"] : FINISH_METHODS;

  function finish() {
    if (!method || parsed === null) return;
    if (method === "pacote") {
      if (!pkg) {
        toast.error("Esse cliente não tem mais pacote com saldo. Escolha outra forma de pagamento.");
        setMethod(null);
        return;
      }
      setOpen(false);
      onChangeStatus(a, "finalizado", { packageId: pkg.id });
      return;
    }
    setOpen(false);
    onChangeStatus(a, "finalizado", { payment: { method, amount: parsed } });
  }

  return (
    <>
      <Button className={cn("h-9 gap-1.5", className)} onClick={() => setOpen(true)}>
        <Check className="size-4" />
        Finalizar
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Como {a.customer_name.split(" ")[0]} pagou?</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-2">
            {methods.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMethod(m);
                  // Plano do Clube e pacote: a receita já entrou (mensalidade / venda do pacote), não aqui.
                  const free = m === "plano" || m === "pacote";
                  if (free) setAmount("0,00");
                  else if (method === "plano" || method === "pacote") setAmount(price.toFixed(2).replace(".", ","));
                }}
                className={cn(
                  "flex h-20 flex-col items-center justify-center gap-1.5 rounded-xl border text-sm font-medium transition",
                  method === m ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary",
                )}
              >
                {PAYMENT_ICON[m]}
                {PAYMENT_LABEL[m]}
                {m === "pacote" && pkg && (
                  <span className="text-[11px] font-normal opacity-80">
                    {pkg.remaining === 1 ? "sobra 1 sessão" : `sobram ${pkg.remaining}`}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`amount-${a.id}`}>Valor recebido (R$)</Label>
            <Input
              id={`amount-${a.id}`}
              inputMode="decimal"
              className="h-11 text-base"
              value={amount}
              disabled={method === "pacote"}
              onChange={(e) => setAmount(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {a.service ? `Preço do serviço: ${formatCurrency(price)}. ` : ""}
              Ajuste se teve desconto ou gorjeta.
              {a.deposit_paid_at && Number(a.deposit_amount) > 0 &&
                ` Sinal de ${formatCurrency(Number(a.deposit_amount))} já recebido por Pix: cobre só a diferença.`}
              {method === "fiado" && " Fica na lista de Fiado até o cliente pagar."}
              {method === "plano" && " Coberto pela assinatura: não entra no caixa."}
              {method === "pacote" && pkg && ` Usa 1 sessão de "${pkg.name}": o dinheiro já entrou na venda do pacote.`}
            </p>
          </div>
          <Button size="lg" className="h-12 text-base" disabled={!method || parsed === null} onClick={finish}>
            {method ? "Finalizar atendimento" : "Escolha a forma de pagamento"}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Forma e valor do pagamento de um atendimento finalizado. */
export function PaymentTag({ a }: { a: AppointmentWithRelations }) {
  if (a.status !== "finalizado" || !a.payment_method) return null;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
      {PAYMENT_LABEL[a.payment_method]} · {formatCurrency(paidAmount(a))}
    </span>
  );
}

export function AppointmentMenu({
  a,
  shop,
  dateIso,
  onChangeStatus,
}: {
  a: AppointmentWithRelations;
  shop: ShopInfo;
  dateIso: string;
  onChangeStatus: ChangeStatus;
}) {
  const message = messageFor(a, shop, dateIso);
  const phone = hasPhone(a);
  const inactive = INACTIVE.includes(a.status);
  const open = (text: string) => window.open(whatsAppLink(a.customer_phone, text), "_blank");

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(customerLink(a, shop));
      toast.success("Link do cliente copiado");
    } catch {
      toast.error("Não foi possível copiar o link.");
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon" aria-label="Mais opções" className="-mr-1 -mt-1">
            <MoreVertical className="size-4" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-60">
        {phone && (
          <DropdownMenuItem onClick={() => open(`Olá, ${a.customer_name.split(" ")[0]}!`)}>
            Abrir conversa ({maskPhone(a.customer_phone)})
          </DropdownMenuItem>
        )}
        {phone && a.status === "confirmado" && (
          <DropdownMenuItem onClick={() => open(reminderMessage(message))}>
            Enviar lembrete com link
          </DropdownMenuItem>
        )}
        {!inactive && a.status !== "finalizado" && (
          <DropdownMenuItem onClick={copyLink}>Copiar link do cliente</DropdownMenuItem>
        )}
        {a.status === "solicitado" && !shop.whatsappAuto && (
          <DropdownMenuItem onClick={() => onChangeStatus(a, "confirmado")}>
            Confirmar sem enviar mensagem
          </DropdownMenuItem>
        )}
        {a.status === "confirmado" && (
          <DropdownMenuItem onClick={() => onChangeStatus(a, "a_caminho")}>
            Marcar como a caminho
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {a.status === "solicitado" && (
          <DropdownMenuItem
            variant="destructive"
            onClick={() => {
              onChangeStatus(a, "cancelado");
              if (phone && !shop.whatsappAuto) open(declineMessage(message));
            }}
          >
            Recusar e avisar cliente
          </DropdownMenuItem>
        )}
        {(a.status === "confirmado" || a.status === "a_caminho" || a.status === "em_andamento") && (
          <>
            <DropdownMenuItem onClick={() => onChangeStatus(a, "faltou")}>
              Cliente faltou
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => onChangeStatus(a, "cancelado")}>
              Cancelar horário
            </DropdownMenuItem>
          </>
        )}
        {(a.status === "finalizado" || inactive) && (
          <DropdownMenuItem onClick={() => onChangeStatus(a, "confirmado")}>
            Voltar para confirmado
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
