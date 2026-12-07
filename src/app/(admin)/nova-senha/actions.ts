"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type NewPasswordState = { error: string | null };

export async function saveNewPassword(_prev: NewPasswordState, formData: FormData): Promise<NewPasswordState> {
  const password = String(formData.get("password") ?? "");
  if (password.length < 6) return { error: "A senha precisa ter pelo menos 6 caracteres." };

  const supabase = await createClient();
  // Os tokens vêm do link do e-mail; o Supabase valida antes de abrir a sessão.
  const { error: linkError } = await supabase.auth.setSession({
    access_token: String(formData.get("access_token") ?? ""),
    refresh_token: String(formData.get("refresh_token") ?? ""),
  });
  if (linkError) return { error: "Esse link expirou ou já foi usado. Peça outro." };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return {
      error: error.code === "same_password"
        ? "A senha nova precisa ser diferente da anterior."
        : "Não foi possível salvar a senha. Peça um link novo.",
    };
  }

  redirect("/admin");
}
