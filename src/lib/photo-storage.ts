import { PHOTO_BUCKET, photoUrl } from "@/lib/photos";
import { createAdminClient } from "@/lib/supabase/admin";

/** Apaga arquivos de foto. O que importa já foi salvo no banco: falha só vira log. */
export async function deletePhotoFiles(paths: (string | null | undefined)[]) {
  const valid = paths.filter((p): p is string => !!photoUrl(p));
  if (!valid.length) return;
  const { error } = await createAdminClient().storage.from(PHOTO_BUCKET).remove(valid);
  if (error) console.error("[fotos] apagar arquivo falhou:", error.message);
}

/** Apaga todas as fotos de uma barbearia (exclusão da conta). */
export async function deleteAllPhotos(barbershopId: string) {
  const { data, error } = await createAdminClient().storage.from(PHOTO_BUCKET).list(barbershopId, { limit: 1000 });
  if (error) console.error("[fotos] listar arquivos falhou:", error.message);
  await deletePhotoFiles((data ?? []).map((f) => `${barbershopId}/${f.name}`));
}
