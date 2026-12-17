"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type SignInState = { error: string | null; unconfirmedEmail?: string };

export async function signIn(_prevState: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    if (error.code === "email_not_confirmed") {
      return {
        error: "Confirme seu e-mail para entrar: enviamos um link quando você criou a conta.",
        unconfirmedEmail: email,
      };
    }
    return { error: "E-mail ou senha inválidos." };
  }

  // Primeiro acesso depois de confirmar o e-mail: a barbearia é criada ao abrir o painel.
  const firstAccess = Boolean(data.user.app_metadata?.pending_signup);
  redirect(firstAccess ? "/admin?bemvindo=1" : "/admin");
}
