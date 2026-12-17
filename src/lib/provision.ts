import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_WEEKLY_HOURS } from "@/lib/hours";
import { slugify } from "@/lib/format";
import { RESERVED_SLUGS } from "@/lib/slugs";

/** Serviços iniciais: o dono ajusta preços depois, mas a página já nasce pronta. */
const STARTER_SERVICES = [
  { name: "Corte", price: 40, duration_minutes: 30 },
  { name: "Barba", price: 30, duration_minutes: 30 },
  { name: "Corte + Barba", price: 60, duration_minutes: 60 },
];

/**
 * Dados do cadastro, guardados em app_metadata da conta (o usuário não consegue
 * editar). A barbearia só é criada depois da confirmação do e-mail: até lá o
 * cadastro não ocupa nome, link nem linha no banco.
 */
const pendingSignupSchema = z.object({
  fullName: z.string(),
  barbershopName: z.string(),
  phone: z.string(),
  takesAppointments: z.boolean(),
  referralCode: z.string().nullable(),
});
export type PendingSignup = z.infer<typeof pendingSignupSchema>;

export function readPendingSignup(appMetadata: unknown): PendingSignup | null {
  const raw = (appMetadata as { pending_signup?: unknown } | null | undefined)?.pending_signup;
  const parsed = pendingSignupSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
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

/**
 * Cria a barbearia, o perfil de dono e os serviços iniciais de uma conta já
 * confirmada. Seguro contra chamadas simultâneas: o perfil usa o id da conta
 * como chave, então só uma vence e a outra desfaz a própria barbearia.
 */
export async function provisionBarbershop(userId: string, pending: PendingSignup): Promise<boolean> {
  const admin = createAdminClient();

  // Indicação (/cadastro?ref=CODIGO): código inexistente só é ignorado.
  const { data: referrer } = pending.referralCode
    ? await admin.from("barbershops").select("id").eq("referral_code", pending.referralCode).maybeSingle()
    : { data: null };

  const { data: barbershop, error: shopError } = await admin
    .from("barbershops")
    .insert({
      name: pending.barbershopName,
      slug: await uniqueSlug(pending.barbershopName),
      phone: pending.phone,
      weekly_hours: DEFAULT_WEEKLY_HOURS,
      referred_by: referrer?.id ?? null,
    })
    .select("id")
    .single();

  const { error: profileError } = barbershop
    ? await admin.from("users").insert({
        id: userId,
        barbershop_id: barbershop.id,
        full_name: pending.fullName,
        role: "owner",
        takes_appointments: pending.takesAppointments,
      })
    : { error: shopError };

  if (shopError || profileError || !barbershop) {
    console.error("[provisionar] criar barbearia falhou:", shopError ?? profileError);
    if (barbershop) await admin.from("barbershops").delete().eq("id", barbershop.id);
    return false;
  }

  await admin
    .from("services")
    .insert(STARTER_SERVICES.map((s) => ({ ...s, barbershop_id: barbershop.id })));
  // Dados já aplicados: tira do metadata para não tentar de novo.
  await admin.auth.admin.updateUserById(userId, { app_metadata: { pending_signup: null } });
  return true;
}
