"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/action-form";
import { money, staffAction, text, uuidOrNull } from "@/lib/action-utils";
import { packageErrorMessage } from "@/lib/packages";
import { todayIso } from "@/lib/time";

function refresh(customerId?: string | null) {
  revalidatePath("/admin");
  revalidatePath("/admin/pacotes");
  revalidatePath("/admin/pacotes/modelos");
  revalidatePath("/admin/financeiro");
  if (customerId) revalidatePath(`/admin/clientes/${customerId}`);
}

/** Cria ou edita um modelo de pacote (só o dono). */
export async function savePackageModel(_prev: FormState, formData: FormData): Promise<FormState> {
  const { error, ctx } = await staffAction(true);
  if (!ctx) return { error };
  const id = uuidOrNull(formData, "id");
  const serviceId = uuidOrNull(formData, "serviceId");
  const name = text(formData, "name");
  const price = money(formData, "price");
  const uses = Number(text(formData, "uses"));
  const validityRaw = text(formData, "validityDays");
  const validity = validityRaw ? Number(validityRaw) : null;
  if (name.length < 2) return { error: "Informe o nome do pacote." };
  if (!serviceId) return { error: "Escolha o serviço do pacote." };
  if (price === null) return { error: "Preço inválido." };
  if (!Number.isInteger(uses) || uses < 1 || uses > 60) return { error: "Quantidade de sessões inválida (de 1 a 60)." };
  if (validity !== null && (!Number.isInteger(validity) || validity < 1 || validity > 730)) {
    return { error: "Validade inválida (de 1 a 730 dias, ou deixe vazio)." };
  }

  const values = {
    name: name.slice(0, 60),
    service_id: serviceId,
    uses,
    price,
    validity_days: validity,
    active: formData.get("active") === "on",
  };
  const { error: dbError } = id
    ? await ctx.supabase.from("service_packages").update(values).eq("id", id)
    : await ctx.supabase.from("service_packages").insert({ ...values, barbershop_id: ctx.barbershop.id });
  if (dbError) return { error: "Não foi possível salvar o pacote." };
  refresh();
  return { error: null, ok: Date.now() };
}

/** Vende um pacote a um cliente; o dinheiro entra no dia da venda. */
export async function sellPackage(_prev: FormState, formData: FormData): Promise<FormState> {
  const { error, ctx } = await staffAction();
  if (!ctx) return { error };
  const customerId = uuidOrNull(formData, "customerId");
  const packageId = uuidOrNull(formData, "packageId");
  const method = text(formData, "method");
  if (!customerId || !packageId) return { error: "Escolha o cliente e o pacote." };
  if (!["dinheiro", "pix", "cartao"].includes(method)) return { error: "Escolha como recebeu." };

  const { error: dbError } = await ctx.supabase.rpc("sell_package", {
    p_customer_id: customerId,
    p_package_id: packageId,
    p_method: method,
    p_purchased_on: todayIso(ctx.barbershop.timezone),
  });
  if (dbError) return { error: packageErrorMessage(dbError, "Não foi possível vender o pacote.") };
  refresh(customerId);
  return { error: null, ok: Date.now(), notice: "Pacote vendido!" };
}

/** Encerra o saldo do pacote (só o dono). A devolução do dinheiro, se houver, é combinada fora do sistema. */
export async function cancelPackage(_prev: FormState, formData: FormData): Promise<FormState> {
  const { error, ctx } = await staffAction(true);
  if (!ctx) return { error };
  const id = uuidOrNull(formData, "id");
  const customerId = uuidOrNull(formData, "customerId");
  if (!id) return { error: "Pacote inválido." };

  const { error: dbError } = await ctx.supabase.rpc("cancel_package", {
    p_id: id,
    p_today: todayIso(ctx.barbershop.timezone),
  });
  if (dbError) return { error: packageErrorMessage(dbError, "Não foi possível cancelar o pacote.") };
  refresh(customerId);
  return { error: null, ok: Date.now() };
}
