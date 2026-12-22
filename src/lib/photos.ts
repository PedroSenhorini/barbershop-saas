/**
 * Logo da barbearia e foto dos barbeiros. No banco fica só o caminho do arquivo
 * no bucket público "fotos" (<barbearia>/<arquivo>.jpg); quem grava é o
 * servidor, depois de conferir que é o dono. O navegador reduz a imagem antes
 * de enviar, o que também apaga o local onde a foto foi tirada.
 */
export const PHOTO_BUCKET = "fotos";
/** Lado do quadrado final, em pixels. */
export const PHOTO_SIZE = 512;
export const PHOTO_MAX_BYTES = 600_000;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PATH = new RegExp(`^${UUID}/${UUID}\\.jpg$`);

/** Nome novo a cada troca: o arquivo antigo pode estar guardado no cache. */
export function newPhotoPath(barbershopId: string) {
  return `${barbershopId}/${crypto.randomUUID()}.jpg`;
}

export function photoUrl(
  path: string | null | undefined,
  base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
): string | null {
  if (!path || !PATH.test(path)) return null;
  return `${base.replace(/\/$/, "")}/storage/v1/object/public/${PHOTO_BUCKET}/${path}`;
}

export function isJpeg(bytes: Uint8Array) {
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function fit(w: number, h: number, size: number, scale: number) {
  const width = Math.round(w * scale);
  const height = Math.round(h * scale);
  return { x: Math.round((size - width) / 2), y: Math.round((size - height) / 2), w: width, h: height };
}

/** Preenche o quadrado e corta a sobra (foto de pessoa). */
export function fitCover(w: number, h: number, size: number) {
  return fit(w, h, size, Math.max(size / w, size / h));
}

/** Cabe inteira no quadrado (logo). */
export function fitContain(w: number, h: number, size: number) {
  return fit(w, h, size, Math.min(size / w, size / h));
}

/** Fundo que não some com a logo: claro para logo escura, escuro para logo clara. */
export function logoBackground(rgba: Uint8ClampedArray): "#ffffff" | "#111827" {
  let sum = 0;
  let weight = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const alpha = rgba[i + 3] / 255;
    sum += alpha * (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]);
    weight += alpha;
  }
  return weight > 0 && sum / weight > 200 ? "#111827" : "#ffffff";
}
