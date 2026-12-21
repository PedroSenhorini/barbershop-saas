"use client";

import { useTransition } from "react";
import { MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { markReminded } from "./actions";

/** Abre o WhatsApp com o lembrete pronto e já tira o agendamento da fila. */
export function ReminderButton({ appointmentId, href }: { appointmentId: string; href: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      className="gap-1.5"
      disabled={pending}
      onClick={() => {
        window.open(href, "_blank", "noopener,noreferrer");
        start(async () => {
          const r = await markReminded(appointmentId);
          if (r.error) toast.error(r.error);
        });
      }}
    >
      <MessageCircle className="size-4" />
      Lembrar
    </Button>
  );
}
