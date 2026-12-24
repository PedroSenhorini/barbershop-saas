"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/action-form";
import { money, staffAction, text, uuidOrNull } from "@/lib/action-utils";
import { isValidMonthIso, monthRange } from "@/lib/finance";
import { consolidatedAvailable, isRegime, revenueItems, type RevenueItem, type RevenueRows } from "@/lib/fiscal";
import type { FiscalNoteReason } from "@/lib/supabase/types";
import { isValidDateIso, todayIso } from "@/lib/time";
import { APPOINTMENT_COLUMNS, CLUB_COLUMNS, PACKAGE_COLUMNS } from "./data";

type Ctx = NonNullable<Awaited<ReturnType<typeof staffAction>>["ctx"]>;

const PATH = "/admin/fiscal";
const FAILED = "Não foi possível salvar. Tente de novo.";

function done(notice?: string): FormState {
  revalidatePath(PATH, "layout");
  return { error: null, ok: Date.now(), notice };
}

/** Número e data da nota que o dono emitiu no site do governo. */
function issueData(formData: FormData, tz: string) {
  const number = text(formData, "number").slice(0, 60);
  const issuedOn = text(formData, "issuedOn");
  if (!number) return { error: "Escreva o número da nota." as const };
  if (!isValidDateIso(issuedOn)) return { error: "Escolha a data em que emitiu." as const };
  if (issuedOn > todayIso(tz)) return { error: "A data da nota não pode ser no futuro." as const };
  return { error: null, number, issued_on: issuedOn };
}

/**
 * Lê a origem da nota no banco: valor, nome e data vêm daqui, nunca do
 * formulário, e a busca pela barbearia é o que garante que ela é do dono.
 */
async function loadSource(ctx: Ctx, kind: string, id: string): Promise<RevenueItem | null> {
  const rows: RevenueRows = { appointments: [], clubPayments: [], packages: [] };
  const shop = ctx.barbershop.id;
  if (kind === "atendimento") {
    const { data } = await ctx.supabase
      .from("appointments")
      .select(APPOINTMENT_COLUMNS)
      .eq("id", id)
      .eq("barbershop_id", shop)
      .eq("status", "finalizado")
      .throwOnError();
    rows.appointments = (data ?? []) as unknown as RevenueRows["appointments"];
  } else if (kind === "clube") {
    const { data } = await ctx.supabase.from("club_payments").select(CLUB_COLUMNS).eq("id", id).eq("barbershop_id", shop).throwOnError();
    rows.clubPayments = (data ?? []) as unknown as RevenueRows["clubPayments"];
  } else if (kind === "pacote") {
    const { data } = await ctx.supabase.from("customer_packages").select(PACKAGE_COLUMNS).eq("id", id).eq("barbershop_id", shop).throwOnError();
    rows.packages = (data ?? []) as unknown as RevenueRows["packages"];
  }
  return revenueItems(rows, ctx.barbershop.timezone)[0] ?? null;
}

const fromSource = (item: RevenueItem, ctx: Ctx, reason: FiscalNoteReason) => ({
  barbershop_id: ctx.barbershop.id,
  source_kind: item.kind,
  source_id: item.id,
  month: item.date.slice(0, 7),
  service_date: item.date,
  customer_name: item.customer.slice(0, 120),
  amount: item.amount,
  reason,
  created_by: ctx.profile.id,
});

export async function saveFiscalSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const { error, ctx } = await staffAction(true);
  if (!ctx) return { error };
  const regime = text(formData, "regime");
  const opened = text(formData, "openedMonth");
  const year = Number(text(formData, "year"));
  const servicesRaw = text(formData, "priorServices");
  const productsRaw = text(formData, "priorProducts");
  const services = servicesRaw ? money(formData, "priorServices") : 0;
  const products = productsRaw ? money(formData, "priorProducts") : 0;

  if (!isRegime(regime)) return { error: "Escolha a situação da barbearia." };
  const currentMonth = todayIso(ctx.barbershop.timezone).slice(0, 7);
  if (opened && (!isValidMonthIso(opened) || opened > currentMonth)) return { error: "Mês de abertura inválido." };
  if (!Number.isInteger(year) || year < 2020 || year > Number(currentMonth.slice(0, 4))) return { error: "Ano inválido." };
  if (services === null || products === null || services >= 1e9 || products >= 1e9) {
    return { error: "Valor inválido. Use só números, como 12000 ou 12.000,00." };
  }

  const now = new Date().toISOString();
  const { error: settingsError } = await ctx.supabase.from("fiscal_settings").upsert({
    barbershop_id: ctx.barbershop.id,
    regime,
    opened_month: regime === "mei" && opened ? opened : null,
    updated_at: now,
  });
  if (settingsError) return { error: FAILED };

  // Só grava o ano se a pergunta foi respondida (0 vale): sem resposta, a tela continua avisando.
  if (servicesRaw || productsRaw) {
    const { error: yearError } = await ctx.supabase.from("fiscal_years").upsert({
      barbershop_id: ctx.barbershop.id,
      year,
      prior_services: services,
      prior_products: products,
      updated_at: now,
    });
    if (yearError) return { error: FAILED };
  }
  return done();
}

/** Marca um serviço que precisa de nota (cliente com CNPJ ou que pediu). */
export async function markNote(_prev: FormState, formData: FormData): Promise<FormState> {
  const { error, ctx } = await staffAction(true);
  if (!ctx) return { error };
  const id = uuidOrNull(formData, "sourceId");
  const reason = text(formData, "reason");
  if (!id || (reason !== "cnpj" && reason !== "pedido")) return { error: "Serviço inválido." };
  const item = await loadSource(ctx, text(formData, "kind"), id);
  if (!item) return { error: "Esse serviço não está mais no faturamento." };

  const { error: dbError } = await ctx.supabase.from("fiscal_notes").insert(fromSource(item, ctx, reason));
  if (dbError) return { error: dbError.code === "23505" ? "Esse serviço já está marcado." : FAILED };
  return done();
}

/** Registra a nota emitida: de um serviço já marcado (id) ou direto (Simples). */
export async function issueNote(_prev: FormState, formData: FormData): Promise<FormState> {
  const { error, ctx } = await staffAction(true);
  if (!ctx) return { error };
  const issue = issueData(formData, ctx.barbershop.timezone);
  if (issue.error !== null) return { error: issue.error };
  const { number, issued_on } = issue;

  const id = uuidOrNull(formData, "id");
  if (id) {
    const { data: note } = await ctx.supabase
      .from("fiscal_notes")
      .select("source_kind, source_id")
      .eq("id", id)
      .eq("barbershop_id", ctx.barbershop.id)
      .is("issued_on", null)
      .maybeSingle();
    if (!note?.source_id) return { error: "Essa nota não está mais na lista. Atualize a página." };
    // Grava o valor de hoje do serviço; se ele saiu do faturamento, fica o valor marcado.
    const item = await loadSource(ctx, note.source_kind, note.source_id);
    const { data } = await ctx.supabase
      .from("fiscal_notes")
      .update({ number, issued_on, ...(item && { amount: item.amount }) })
      .eq("id", id)
      .is("issued_on", null)
      .select("id");
    return data?.length ? done() : { error: FAILED };
  }

  const sourceId = uuidOrNull(formData, "sourceId");
  const item = sourceId ? await loadSource(ctx, text(formData, "kind"), sourceId) : null;
  if (!item) return { error: "Esse serviço não está mais no faturamento." };
  const { error: dbError } = await ctx.supabase
    .from("fiscal_notes")
    .insert({ ...fromSource(item, ctx, "normal"), number, issued_on });
  if (dbError) return { error: dbError.code === "23505" ? "Esse serviço já tem nota registrada." : FAILED };
  return done();
}

/** Nota única do mês (só MEI): guarda o valor que o dono diz ter emitido. */
export async function issueMonthlyNote(_prev: FormState, formData: FormData): Promise<FormState> {
  const { error, ctx } = await staffAction(true);
  if (!ctx) return { error };
  const month = text(formData, "month");
  const amount = money(formData, "amount");
  const today = todayIso(ctx.barbershop.timezone);
  if (!isValidMonthIso(month) || month > today.slice(0, 7)) return { error: "Mês inválido." };
  if (amount === null || amount <= 0 || amount >= 1e9) return { error: "Escreva o valor da nota." };
  const issue = issueData(formData, ctx.barbershop.timezone);
  if (issue.error !== null) return { error: issue.error };

  const { data: settings } = await ctx.supabase
    .from("fiscal_settings")
    .select("regime, opened_month")
    .eq("barbershop_id", ctx.barbershop.id)
    .maybeSingle();
  if (!settings || !consolidatedAvailable(settings.regime, month)) {
    return { error: "A nota única do mês é só para MEI, a partir de janeiro de 2027." };
  }
  if (settings.opened_month && month < settings.opened_month) return { error: "Seu MEI ainda não estava aberto nesse mês." };

  const { last } = monthRange(month);
  const { error: dbError } = await ctx.supabase.from("fiscal_notes").insert({
    barbershop_id: ctx.barbershop.id,
    source_kind: "mensal",
    month,
    service_date: last,
    amount,
    reason: "normal",
    number: issue.number,
    issued_on: issue.issued_on,
    created_by: ctx.profile.id,
  });
  if (dbError) return { error: dbError.code === "23505" ? "A nota única deste mês já foi registrada." : FAILED };
  return done();
}

/** Tira da lista um serviço marcado que ainda não teve nota emitida. */
export async function unmarkNote(_prev: FormState, formData: FormData): Promise<FormState> {
  const { error, ctx } = await staffAction(true);
  if (!ctx) return { error };
  const id = uuidOrNull(formData, "id");
  if (!id) return { error: "Nota inválida." };
  const { data } = await ctx.supabase
    .from("fiscal_notes")
    .delete()
    .eq("id", id)
    .eq("barbershop_id", ctx.barbershop.id)
    .is("issued_on", null)
    .select("id");
  return data?.length ? done() : { error: "Não foi possível tirar da lista." };
}

/** Desfaz um registro errado. Não cancela a nota no governo. */
export async function undoIssuedNote(_prev: FormState, formData: FormData): Promise<FormState> {
  const { error, ctx } = await staffAction(true);
  if (!ctx) return { error };
  const id = uuidOrNull(formData, "id");
  if (!id) return { error: "Nota inválida." };
  const { data: note } = await ctx.supabase
    .from("fiscal_notes")
    .select("reason")
    .eq("id", id)
    .eq("barbershop_id", ctx.barbershop.id)
    .maybeSingle();
  if (!note) return { error: "Nota não encontrada." };

  // Marcada pelo dono volta para "falta emitir"; registrada direto some.
  const table = ctx.supabase.from("fiscal_notes");
  const { data } =
    note.reason === "normal"
      ? await table.delete().eq("id", id).eq("barbershop_id", ctx.barbershop.id).select("id")
      : await table.update({ number: null, issued_on: null }).eq("id", id).eq("barbershop_id", ctx.barbershop.id).select("id");
  return data?.length ? done() : { error: "Não foi possível desfazer." };
}
