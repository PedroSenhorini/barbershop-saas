"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/action-form";
import { money, staffAction, text } from "@/lib/action-utils";

export async function saveLoyaltySettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const { error, ctx } = await staffAction(true);
  if (!ctx) return { error };

  const cashback = Number((text(formData, "cashback") || "0").replace(",", "."));
  if (!Number.isFinite(cashback) || cashback < 0 || cashback > 50) return { error: "Cashback entre 0% e 50%." };

  const google = text(formData, "google");
  if (google && !/^https:\/\/\S+$/.test(google)) return { error: "O link do Google precisa começar com https://" };

  const pixel = text(formData, "pixel").replace(/\D/g, "");
  if (pixel && (pixel.length < 5 || pixel.length > 20)) return { error: "ID do pixel inválido (só números)." };

  const instagram = text(formData, "instagram").replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/.*$/, "");
  if (instagram && !/^[A-Za-z0-9._]{1,30}$/.test(instagram)) return { error: "Usuário do Instagram inválido." };

  const about = text(formData, "about").slice(0, 600);

  // Sinal contra falta: vazio ou 0 desliga. Sem chave Pix não há como cobrar.
  const depositRaw = text(formData, "deposit");
  const deposit = depositRaw ? money(formData, "deposit") : 0;
  if (deposit === null || deposit < 0 || deposit > 500) return { error: "Sinal entre R$ 0 e R$ 500." };
  const pixKey = text(formData, "pixKey").slice(0, 100);
  if (deposit > 0 && !pixKey) return { error: "Informe a chave Pix para cobrar sinal." };

  const { data, error: updateError } = await ctx.supabase
    .from("barbershops")
    .update({
      cashback_percent: Math.round(cashback * 100) / 100,
      google_review_url: google || null,
      meta_pixel_id: pixel || null,
      instagram: instagram || null,
      about: about || null,
      deposit_amount: deposit > 0 ? Math.round(deposit * 100) / 100 : null,
      pix_key: pixKey || null,
    })
    .eq("id", ctx.barbershop.id)
    .select("id");
  if (updateError) console.error("[fidelidade] falha ao salvar:", updateError.message);
  if (!data?.length) return { error: "Não foi possível salvar." };

  revalidatePath("/admin/fidelidade");
  revalidatePath(`/${ctx.barbershop.slug}`);
  return { error: null, ok: Date.now() };
}
