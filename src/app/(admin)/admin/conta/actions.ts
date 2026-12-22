"use server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { confirmsName, deletionScope } from "@/lib/account";
import { getStaffContext } from "@/lib/auth";
import { deleteInstance, evolutionConfigured, logout } from "@/lib/evolution";
import { deleteAllPhotos, deletePhotoFiles } from "@/lib/photo-storage";
import { RATE_LIMITS, RATE_LIMIT_MESSAGE, allowRequest } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type DeleteAccountState = { error: string | null };

export async function deleteAccount(_prev: DeleteAccountState, formData: FormData): Promise<DeleteAccountState> {
  const ctx = await getStaffContext();
  if (!ctx) return { error: "Sua sessão expirou. Entre de novo." };
  const { profile, barbershop } = ctx;

  // Limite antes de testar a senha: sem ele, quem pegasse um celular aberto
  // poderia ficar tentando senhas por aqui. Conta cada tentativa, certa ou errada.
  if (!(await allowRequest(RATE_LIMITS.excluirConta))) return { error: RATE_LIMIT_MESSAGE };

  // Pede a senha de novo: um celular esquecido aberto no balcão não pode
  // bastar para apagar a barbearia.
  const { data: auth } = await ctx.supabase.auth.getClaims();
  const email = auth?.claims.email;
  const probe = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const { error: wrongPassword } = email
    ? await probe.auth.signInWithPassword({ email, password: String(formData.get("password") ?? "") })
    : { error: true };
  if (wrongPassword) return { error: "Senha incorreta." };

  const admin = createAdminClient();
  const { data: staff, error: staffError } = await admin
    .from("users")
    .select("id, role, active")
    .eq("barbershop_id", barbershop.id);
  if (staffError || !staff) return { error: "Não foi possível excluir agora. Tente de novo." };

  const otherOwners = staff.filter((s) => s.id !== profile.id && s.role === "owner" && s.active).length;

  if (deletionScope(profile.role, otherOwners) === "acesso") {
    const { error } = await admin.auth.admin.deleteUser(profile.id);
    if (error) return { error: "Não foi possível excluir agora. Tente de novo." };
    await deletePhotoFiles([profile.avatar_url]);
  } else {
    if (!confirmsName(String(formData.get("confirm") ?? ""), barbershop.name)) {
      return { error: "Digite o nome da barbearia exatamente como aparece acima." };
    }
    const { data: connection, error: connectionError } = await admin
      .from("whatsapp_connections")
      .select("instance_name")
      .eq("barbershop_id", barbershop.id)
      .maybeSingle();
    if (connectionError) console.error("[conta] ler conexão do WhatsApp falhou:", connectionError.message);

    const { error } = await admin.rpc("delete_barbershop", { p_barbershop_id: barbershop.id });
    if (error) {
      console.error("[conta] delete_barbershop falhou:", error);
      return { error: "Não foi possível excluir. Nada foi apagado; fale com o suporte." };
    }

    // Daqui para baixo os dados já se foram: falhas só são registradas.
    await deleteAllPhotos(barbershop.id);
    if (connection && evolutionConfigured()) {
      // Desconecta antes: a Evolution recusa excluir uma instância conectada.
      // Se já estava desconectada, o logout falha e a exclusão segue.
      const loggedOut = await logout(connection.instance_name);
      if (!loggedOut.ok) console.error("[conta] desconectar WhatsApp falhou:", loggedOut.error);
      const removed = await deleteInstance(connection.instance_name);
      if (!removed.ok) console.error("[conta] excluir instância do WhatsApp falhou:", removed.error);
    }
    for (const member of staff) {
      const { error: userError } = await admin.auth.admin.deleteUser(member.id);
      if (userError) console.error(`[conta] apagar login ${member.id} falhou:`, userError.message);
    }
  }

  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/conta-excluida");
}
