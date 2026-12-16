import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** E-mails do dono do sistema (SUPERADMIN_EMAILS, separados por vírgula). */
export function superadminEmails() {
  return (process.env.SUPERADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Painel do dono do sistema. getUser (e não getClaims) confirma a sessão no
 * servidor de auth: é o que libera a service role, então vale o custo extra.
 * Quem não é superadmin recebe 404, sem revelar que a rota existe.
 */
export async function requireSuperadmin() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email?.toLowerCase();
  if (!email) redirect("/login");
  // E-mail não confirmado nunca vale como dono do sistema, mesmo que esteja na lista.
  if (!data.user?.email_confirmed_at || !superadminEmails().includes(email)) notFound();
  return { email };
}
