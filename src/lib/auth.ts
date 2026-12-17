import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { provisionBarbershop, readPendingSignup } from "@/lib/provision";
import type { Barbershop, StaffUser } from "@/lib/supabase/types";

/**
 * Sessão do painel: usuário logado + perfil de staff + barbearia. Cacheado por
 * request para o layout e a página não repetirem as mesmas consultas.
 */
export const getStaffContext = cache(async () => {
  const supabase = await createClient();
  // getClaims valida o JWT localmente (chaves assimétricas do projeto), sem a
  // ida ao servidor de auth que o getUser faz a cada chamada.
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims.sub;
  if (!userId) return null;

  const fetchProfile = () =>
    supabase
      .from("users")
      .select("*, barbershop:barbershops(*)")
      .eq("id", userId)
      .maybeSingle()
      .throwOnError();

  let { data } = await fetchProfile();

  // Primeiro acesso depois de confirmar o e-mail: cria a barbearia com os dados
  // do cadastro. Quem chega aqui já tem sessão, e a sessão só existe com e-mail confirmado.
  if (!data) {
    const pending = readPendingSignup(auth?.claims.app_metadata);
    if (pending && (await provisionBarbershop(userId, pending))) ({ data } = await fetchProfile());
  }

  if (!data || !data.active) return null;

  const { barbershop, ...profile } = data as StaffUser & {
    barbershop: Barbershop;
  };
  return { supabase, profile: profile as StaffUser, barbershop };
});

export async function requireStaff() {
  const ctx = await getStaffContext();
  if (!ctx) redirect("/sair");
  return ctx;
}

export async function requireOwnerPage() {
  const ctx = await requireStaff();
  if (ctx.profile.role !== "owner") redirect("/admin");
  return ctx;
}
