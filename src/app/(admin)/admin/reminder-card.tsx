import Link from "next/link";
import { ArrowRight, BellRing } from "lucide-react";
import type { requireStaff } from "@/lib/auth";
import { countPendingReminders } from "@/lib/reminder-queue";

type Supabase = Awaited<ReturnType<typeof requireStaff>>["supabase"];

/**
 * "Lembrar amanhã": quantos clientes de amanhã ainda não receberam lembrete,
 * com a porta para a fila. Some quando não há ninguém, e some se der erro ao
 * contar: a agenda do dia não pode quebrar por causa deste cartão.
 */
export async function ReminderCard({ supabase, timezone }: { supabase: Supabase; timezone: string }) {
  let tomorrow = 0;
  let today = 0;
  try {
    [today, tomorrow] = await Promise.all([
      countPendingReminders(supabase, timezone, "today"),
      countPendingReminders(supabase, timezone, "tomorrow"),
    ]);
  } catch {
    return null;
  }
  const count = today + tomorrow;
  if (count === 0) return null;
  const when = today > 0 && tomorrow > 0 ? "hoje e amanhã" : today > 0 ? "hoje" : "amanhã";

  return (
    <Link
      href="/admin/lembrar"
      className="flex items-center gap-3 rounded-xl border border-primary/40 bg-primary/5 p-4 transition hover:border-primary"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
        <BellRing className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {count === 1 ? "1 cliente" : `${count} clientes`} para lembrar {when}
        </p>
        <p className="text-sm text-muted-foreground">Quem é lembrado falta menos. Um toque por cliente.</p>
      </div>
      <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}
