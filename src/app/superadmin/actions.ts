"use server";

import { revalidatePath } from "next/cache";
import { text, uuidOrNull } from "@/lib/action-utils";
import { nextPaidUntil } from "@/lib/billing";
import { parseMoney } from "@/lib/finance";
import { requireSuperadmin } from "@/lib/superadmin";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Barbershop } from "@/lib/supabase/types";

const PAID_PLANS = ["ativo", "individual", "duo", "time", "premium"] as const;
const ALL_PLANS = ["teste", ...PAID_PLANS] as const;

/** Toda ação confere o superadmin de novo: server action é um POST público. */
async function guard(formData: FormData) {
  await requireSuperadmin();
  const id = uuidOrNull(formData, "id");
  if (!id) throw new Error("Barbearia inválida.");
  return { id, admin: createAdminClient() };
}

function done() {
  revalidatePath("/superadmin");
}

/** Pagamento recebido: estende o vencimento, ativa e registra o histórico. */
export async function registerPayment(formData: FormData) {
  const { id, admin } = await guard(formData);
  const { data: shop } = await admin
    .from("barbershops")
    .select("plan, paid_until")
    .eq("id", id)
    .single()
    .throwOnError();

  const chosen = text(formData, "plan");
  // Plano de teste não é pago: sem escolha válida, assume o 'ativo'.
  const plan = (PAID_PLANS as readonly string[]).includes(chosen)
    ? (chosen as Barbershop["plan"])
    : shop.plan === "teste"
      ? "ativo"
      : shop.plan;
  const days = Math.min(366, Math.max(1, Number(text(formData, "days")) || 30));
  const paidUntil = nextPaidUntil(shop.paid_until, Date.now(), days);

  await admin
    .from("barbershops")
    .update({ plan, active: true, paid_until: paidUntil })
    .eq("id", id)
    .throwOnError();
  await admin
    .from("system_payments")
    .insert({
      barbershop_id: id,
      plan,
      amount: parseMoney(text(formData, "amount")),
      period_until: paidUntil,
      note: text(formData, "note").slice(0, 200) || null,
    })
    .throwOnError();
  done();
}

export async function setPlan(formData: FormData) {
  const { id, admin } = await guard(formData);
  const plan = text(formData, "plan");
  if (!(ALL_PLANS as readonly string[]).includes(plan)) throw new Error("Plano inválido.");
  await admin.from("barbershops").update({ plan: plan as Barbershop["plan"] }).eq("id", id).throwOnError();
  done();
}

export async function setActive(formData: FormData) {
  const { id, admin } = await guard(formData);
  await admin
    .from("barbershops")
    .update({ active: text(formData, "active") === "true" })
    .eq("id", id)
    .throwOnError();
  done();
}

/** Mais dias de teste, contados a partir de agora ou do fim atual, o que for maior. */
export async function extendTrial(formData: FormData) {
  const { id, admin } = await guard(formData);
  const days = Math.min(60, Math.max(1, Number(text(formData, "days")) || 7));
  const { data: shop } = await admin
    .from("barbershops")
    .select("trial_ends_at")
    .eq("id", id)
    .single()
    .throwOnError();
  const base = Math.max(Date.now(), shop.trial_ends_at ? Date.parse(shop.trial_ends_at) : 0);
  await admin
    .from("barbershops")
    .update({ plan: "teste", active: true, trial_ends_at: new Date(base + days * 86_400_000).toISOString() })
    .eq("id", id)
    .throwOnError();
  done();
}
