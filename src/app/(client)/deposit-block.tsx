"use client";

import { Banknote, Copy, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { depositWhatsAppMessage } from "@/lib/deposit";
import { formatCurrency } from "@/lib/format";
import { whatsAppLink } from "@/lib/whatsapp";

/**
 * Pedido de sinal (Pix manual) para quem já faltou. Mostrado na tela de sucesso
 * do agendamento e na página pessoal do cliente. Quem confirma o recebimento é
 * a equipe, no painel.
 */
export function DepositBlock({
  amount,
  pixKey,
  barbershopPhone,
  customerName,
}: {
  amount: number;
  pixKey: string;
  barbershopPhone: string | null;
  customerName: string;
}) {
  async function copyKey() {
    try {
      await navigator.clipboard.writeText(pixKey);
      toast.success("Chave Pix copiada");
    } catch {
      toast.info(pixKey, { description: "Copie a chave acima" });
    }
  }

  return (
    <div className="w-full space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-left dark:border-amber-800 dark:bg-amber-950/40">
      <div className="space-y-1">
        <p className="flex items-center gap-2 font-medium">
          <Banknote className="size-4" />
          Sinal de {formatCurrency(amount)} para garantir o horário
        </p>
        <p className="text-sm text-muted-foreground">
          Faça um Pix para a chave abaixo e envie o comprovante pelo WhatsApp. A barbearia confirma o horário quando o
          sinal chegar.
        </p>
      </div>
      <p className="break-all rounded-lg bg-background px-3 py-3 text-sm font-medium">{pixKey}</p>
      <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
        <Button variant="outline" className="h-11 gap-1.5" onClick={copyKey}>
          <Copy className="size-4" />
          Copiar chave
        </Button>
        {barbershopPhone && (
          <a
            href={whatsAppLink(barbershopPhone, depositWhatsAppMessage({ customerName, amount }))}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants({ variant: "outline" }), "h-11 gap-1.5")}
          >
            <MessageCircle className="size-4" />
            Enviar comprovante
          </a>
        )}
      </div>
    </div>
  );
}
