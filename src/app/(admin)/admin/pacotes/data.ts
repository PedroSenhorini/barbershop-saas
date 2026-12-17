import type { requireStaff } from "@/lib/auth";
import { fetchAll } from "@/lib/customer-data";
import { pickPackageToUse, remainingUses } from "@/lib/packages";
import type { Appointment, PackageOption } from "@/lib/supabase/types";

type Supabase = Awaited<ReturnType<typeof requireStaff>>["supabase"];

/** Quantas sessões já foram usadas em cada pacote (atendimentos finalizados ligados a ele). */
export async function usedByPackage(supabase: Supabase, packageIds: string[]): Promise<Record<string, number>> {
  if (packageIds.length === 0) return {};
  const used: Record<string, number> = {};
  // Em blocos de 100 ids: a lista vai na URL e não pode ficar longa demais.
  for (let i = 0; i < packageIds.length; i += 100) {
    const chunk = packageIds.slice(i, i + 100);
    const rows = await fetchAll((from, to) =>
      supabase
        .from("appointments")
        .select("customer_package_id")
        .in("customer_package_id", chunk)
        .eq("status", "finalizado")
        .order("id")
        .range(from, to),
    );
    for (const row of rows) {
      if (row.customer_package_id) used[row.customer_package_id] = (used[row.customer_package_id] ?? 0) + 1;
    }
  }
  return used;
}

/**
 * Para cada atendimento ainda em aberto, o pacote do cliente que pode pagá-lo
 * (o que vence antes, mesmo serviço, com saldo). Atendimentos sem pacote ficam de fora.
 */
export async function packageOptionsFor(
  supabase: Supabase,
  appointments: Pick<Appointment, "id" | "customer_id" | "service_id" | "status">[],
  todayIso: string,
): Promise<Record<string, PackageOption>> {
  const open = appointments.filter(
    (a) => a.customer_id && ["solicitado", "confirmado", "a_caminho", "em_andamento"].includes(a.status),
  );
  const customerIds = [...new Set(open.map((a) => a.customer_id as string))];
  if (customerIds.length === 0) return {};

  const { data: packages } = await supabase
    .from("customer_packages")
    .select("id, customer_id, service_id, status, uses_total, expires_on, name")
    .in("customer_id", customerIds)
    .eq("status", "ativo")
    .throwOnError();
  if (!packages?.length) return {};

  const used = await usedByPackage(
    supabase,
    packages.map((p) => p.id),
  );

  const result: Record<string, PackageOption> = {};
  for (const a of open) {
    const mine = packages.filter((p) => p.customer_id === a.customer_id);
    const pick = pickPackageToUse(mine, used, a.service_id, todayIso);
    if (pick) result[a.id] = { id: pick.id, name: pick.name, remaining: remainingUses(pick, used[pick.id] ?? 0) };
  }
  return result;
}
