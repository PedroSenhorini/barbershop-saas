"use server";

import { redirect } from "next/navigation";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSiteUrl } from "@/lib/site-url";
import { DEFAULT_WEEKLY_HOURS } from "@/lib/hours";
import { onlyDigits, slugify } from "@/lib/format";
import { normalizeReferralCode } from "@/lib/referral";
import { RESERVED_SLUGS } from "@/lib/slugs";
import { RATE_LIMITS, RATE_LIMIT_MESSAGE, allowRequest } from "@/lib/rate-limit";
import { HONEYPOT_FIELD, TURNSTILE_FIELD, verifyTurnstile } from "@/lib/turnstile";

/** Serviços iniciais: o dono ajusta preços depois, mas a página já nasce pronta. */
const STARTER_SERVICES = [
  { name: "Corte", price: 40, duration_minutes: 30 },
  { name: "Barba", price: 30, duration_minutes: 30 },
  { name: "Corte + Barba", price: 60, duration_minutes: 60 },
];

const signUpSchema = z.object({
  fullName: z.string().trim().min(2, "Informe seu nome."),
  barbershopName: z.string().trim().min(2, "Informe o nome da barbearia."),
  phone: z
    .string()
    .transform(onlyDigits)
    .refine((v) => v.length === 10 || v.length === 11, "Informe o WhatsApp com DDD."),
  email: z.string().trim().toLowerCase().email("E-mail inválido."),
  password: z.string().min(6, "A senha precisa ter pelo menos 6 caracteres."),
  takesAppointments: z.boolean(),
});

export type SignUpState = {
  error: string | null;
  // Devolvido para o form não se apagar quando há erro (React 19 reseta o form).
  values?: Record<string, string>;
  // Muda a cada tentativa com erro: remonta o Turnstile, cujo token vale uma vez.
  attempt?: number;
  // Conta criada, mas só entra depois de confirmar o e-mail (link enviado).
  pendingEmail?: string;
  // false: o envio falhou na hora; a tela oferece "Reenviar".
  emailSent?: boolean;
};

/**
 * Envia (ou reenvia) o link de confirmação do e-mail. Fluxo "implicit" pelo
 * mesmo motivo da recuperação de senha: o link abre no app de e-mail, que
 * costuma ser outro navegador. A confirmação só ativa a conta; a pessoa volta
 * ao /login e entra com a senha.
 */
async function sendConfirmationEmail(email: string) {
  const supabase = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { flowType: "implicit", autoRefreshToken: false, persistSession: false } },
  );
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${await getSiteUrl()}/login?confirmado=1` },
  });
  if (error) console.error("[cadastro] envio da confirmação falhou:", error.message);
  return !error;
}

export type ResendState = { ok: boolean; message: string };

/** "Reenviar e-mail de confirmação". Mesma resposta com ou sem conta, para não revelar quem tem cadastro. */
export async function resendConfirmation(rawEmail: string): Promise<ResendState> {
  const email = z.string().trim().toLowerCase().email().safeParse(rawEmail);
  if (!email.success) return { ok: false, message: "E-mail inválido." };
  if (!(await allowRequest(RATE_LIMITS.reenviarConfirmacao))) return { ok: false, message: RATE_LIMIT_MESSAGE };
  await sendConfirmationEmail(email.data);
  return { ok: true, message: "Se esse e-mail tem cadastro pendente, o link chega em instantes. Olhe também o spam." };
}

async function uniqueSlug(name: string) {
  const admin = createAdminClient();
  const base = slugify(name) || "barbearia";
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? base : `${base}-${i + 1}`;
    if (RESERVED_SLUGS.has(candidate)) continue;
    const { count } = await admin
      .from("barbershops")
      .select("id", { count: "exact", head: true })
      .eq("slug", candidate);
    if (!count) return candidate;
  }
  return `${base}-${crypto.randomUUID().slice(0, 6)}`;
}

export async function signUp(
  _prev: SignUpState,
  formData: FormData,
): Promise<SignUpState> {
  // Robô preencheu o campo-isca: finge sucesso (mesmo redirect do caminho
  // normal, que sem sessão cai no login) e não grava nada.
  if (formData.get(HONEYPOT_FIELD)) redirect("/admin?bemvindo=1");

  const parsed = signUpSchema.safeParse({
    fullName: formData.get("fullName"),
    barbershopName: formData.get("barbershopName"),
    phone: formData.get("phone") ?? "",
    email: formData.get("email"),
    password: formData.get("password"),
    takesAppointments: formData.get("takesAppointments") === "on",
  });
  const values = {
    fullName: String(formData.get("fullName") ?? ""),
    barbershopName: String(formData.get("barbershopName") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    email: String(formData.get("email") ?? ""),
  };
  const fail = (error: string): SignUpState => ({ error, values, attempt: Date.now() });

  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const input = parsed.data;

  if (!(await allowRequest(RATE_LIMITS.cadastroBarbearia))) return fail(RATE_LIMIT_MESSAGE);

  if (!(await verifyTurnstile(formData.get(TURNSTILE_FIELD)))) {
    return fail("Não conseguimos confirmar que você não é um robô. Tente de novo.");
  }

  const admin = createAdminClient();

  // Conta criada SEM e-mail confirmado: o login só funciona depois do clique no
  // link enviado ao final. Sem isso qualquer um cadastraria o e-mail de outra pessoa
  // (inclusive o do superadmin).
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: false,
  });
  if (createError || !created.user) {
    console.error("[cadastro] createUser falhou:", createError);
    const taken = createError?.message.toLowerCase().includes("already");
    return fail(
      taken
        ? "Já existe uma conta com esse e-mail. Faça login."
        : "Não foi possível criar a conta. Tente novamente.",
    );
  }
  const userId = created.user.id;

  // Indicação (/cadastro?ref=CODIGO): guarda quem indicou. Código inválido
  // ou inexistente só é ignorado; não impede o cadastro.
  const referralCode = normalizeReferralCode(formData.get("ref"));
  const { data: referrer } = referralCode
    ? await admin.from("barbershops").select("id").eq("referral_code", referralCode).maybeSingle()
    : { data: null };

  const { data: barbershop, error: shopError } = await admin
    .from("barbershops")
    .insert({
      name: input.barbershopName,
      slug: await uniqueSlug(input.barbershopName),
      phone: input.phone,
      weekly_hours: DEFAULT_WEEKLY_HOURS,
      referred_by: referrer?.id ?? null,
    })
    .select("id")
    .single();

  const { error: profileError } = barbershop
    ? await admin.from("users").insert({
        id: userId,
        barbershop_id: barbershop.id,
        full_name: input.fullName,
        role: "owner",
        takes_appointments: input.takesAppointments,
      })
    : { error: shopError };

  if (shopError || profileError || !barbershop) {
    console.error("[cadastro] criar barbearia falhou:", shopError ?? profileError);
    // Desfaz tudo para o e-mail poder ser usado numa nova tentativa.
    if (barbershop) await admin.from("barbershops").delete().eq("id", barbershop.id);
    await admin.auth.admin.deleteUser(userId);
    return fail("Não foi possível criar a barbearia. Tente novamente.");
  }

  await admin
    .from("services")
    .insert(STARTER_SERVICES.map((s) => ({ ...s, barbershop_id: barbershop.id })));

  const emailSent = await sendConfirmationEmail(input.email);
  return { error: null, pendingEmail: input.email, emailSent };
}
