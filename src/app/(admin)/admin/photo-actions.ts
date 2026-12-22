"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getStaffContext } from "@/lib/auth";
import { deletePhotoFiles } from "@/lib/photo-storage";
import { isJpeg, newPhotoPath, PHOTO_BUCKET, PHOTO_MAX_BYTES } from "@/lib/photos";
import { createAdminClient } from "@/lib/supabase/admin";

const targetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("logo") }),
  z.object({ kind: z.literal("equipe"), staffId: z.string().uuid() }),
]);

export type PhotoTarget = z.infer<typeof targetSchema>;
type Result = { success: true } | { error: string };

/** Só o dono mexe, e só na própria barbearia. Devolve o caminho atual da foto. */
async function resolveTarget(input: PhotoTarget) {
  const ctx = await getStaffContext();
  if (!ctx || ctx.profile.role !== "owner") return { error: "Apenas o dono pode trocar as fotos." };
  const parsed = targetSchema.safeParse(input);
  if (!parsed.success) return { error: "Pedido inválido." };
  const target = parsed.data;
  if (target.kind === "logo") return { ctx, target, current: ctx.barbershop.logo_path };

  const { data: member } = await ctx.supabase
    .from("users")
    .select("avatar_url")
    .eq("id", target.staffId)
    .eq("barbershop_id", ctx.barbershop.id)
    .maybeSingle();
  if (!member) return { error: "Pessoa não encontrada na sua equipe." };
  return { ctx, target, current: member.avatar_url };
}

/** Service role: a sessão não tem permissão de gravar estas colunas (schema.sql). */
async function writePath(barbershopId: string, target: PhotoTarget, path: string | null) {
  const admin = createAdminClient();
  const { data, error } =
    target.kind === "logo"
      ? await admin.from("barbershops").update({ logo_path: path }).eq("id", barbershopId).select("id")
      : await admin
          .from("users")
          .update({ avatar_url: path })
          .eq("id", target.staffId)
          .eq("barbershop_id", barbershopId)
          .select("id");
  if (error) console.error("[fotos] gravar no banco falhou:", error.message);
  return !error && !!data?.length;
}

function refresh(slug: string) {
  revalidatePath("/admin", "layout");
  revalidatePath(`/${slug}`);
}

export async function savePhoto(input: PhotoTarget, formData: FormData): Promise<Result> {
  const found = await resolveTarget(input);
  if ("error" in found) return { error: found.error ?? "Pedido inválido." };
  const { ctx, target, current } = found;

  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { error: "Escolha uma imagem." };
  if (file.size > PHOTO_MAX_BYTES) return { error: "Imagem grande demais." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isJpeg(bytes)) return { error: "Essa imagem não pôde ser lida. Tente outra." };

  const path = newPhotoPath(ctx.barbershop.id);
  const { error } = await createAdminClient()
    .storage.from(PHOTO_BUCKET)
    .upload(path, bytes, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) {
    console.error("[fotos] enviar arquivo falhou:", error.message);
    return { error: "Não foi possível salvar a imagem. Tente de novo." };
  }
  if (!(await writePath(ctx.barbershop.id, target, path))) {
    await deletePhotoFiles([path]);
    return { error: "Não foi possível salvar a imagem. Tente de novo." };
  }
  await deletePhotoFiles([current]);
  refresh(ctx.barbershop.slug);
  return { success: true };
}

export async function removePhoto(input: PhotoTarget): Promise<Result> {
  const found = await resolveTarget(input);
  if ("error" in found) return { error: found.error ?? "Pedido inválido." };
  const { ctx, target, current } = found;
  if (!(await writePath(ctx.barbershop.id, target, null))) return { error: "Não foi possível remover. Tente de novo." };
  await deletePhotoFiles([current]);
  refresh(ctx.barbershop.slug);
  return { success: true };
}
