"use client";

import { useRef, useState, useTransition } from "react";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { removePhoto, savePhoto, type PhotoTarget } from "@/app/(admin)/admin/photo-actions";
import { Photo } from "@/components/photo";
import { Button } from "@/components/ui/button";
import { fitContain, fitCover, logoBackground, PHOTO_MAX_BYTES, PHOTO_SIZE } from "@/lib/photos";
import { cn } from "@/lib/utils";

/** Reduz para um quadrado de 512 px em JPEG, no próprio aparelho. */
export async function shrinkPhoto(file: Blob, mode: "logo" | "pessoa"): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = PHOTO_SIZE;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx || !img.naturalWidth || !img.naturalHeight) throw new Error("imagem sem tamanho");
    ctx.imageSmoothingQuality = "high";

    const fit = mode === "logo" ? fitContain : fitCover;
    const box = fit(img.naturalWidth, img.naturalHeight, PHOTO_SIZE);
    ctx.drawImage(img, box.x, box.y, box.w, box.h);

    // JPEG não tem transparência: sem um fundo por trás, ela vira preto.
    const background =
      mode === "logo" ? logoBackground(ctx.getImageData(0, 0, PHOTO_SIZE, PHOTO_SIZE).data) : "#ffffff";
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);

    for (const quality of [0.86, 0.7, 0.5]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= PHOTO_MAX_BYTES) return blob;
    }
    throw new Error("imagem grande demais");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PhotoPicker({
  target,
  src,
  name,
  photoClassName,
  compact,
  children,
}: {
  target: PhotoTarget;
  src: string | null;
  /** De quem é: "da barbearia", "de João". Vai no texto para leitor de tela. */
  name: string;
  photoClassName?: string;
  /** Na lista da equipe: só a foto, com a câmera por cima. */
  compact?: boolean;
  /** O que aparece quando não há foto. */
  children: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [preview, setPreview] = useState<string | null>(null);
  const label = target.kind === "logo" ? "logo" : "foto";

  function choose(file: File | undefined) {
    if (!file) return;
    startTransition(async () => {
      let blob: Blob;
      try {
        blob = await shrinkPhoto(file, target.kind === "logo" ? "logo" : "pessoa");
      } catch {
        toast.error("Não consegui abrir essa imagem. Tente uma foto em JPG ou PNG.");
        return;
      }
      const local = URL.createObjectURL(blob);
      setPreview(local);
      const data = new FormData();
      data.set("photo", blob, "foto.jpg");
      const result = await savePhoto(target, data).catch(() => ({ error: "Sem conexão. A imagem não foi salva." }));
      setPreview(null);
      URL.revokeObjectURL(local);
      if ("error" in result) toast.error(result.error);
      else toast.success(target.kind === "logo" ? "Logo salva!" : "Foto salva!");
    });
  }

  function remove() {
    if (!window.confirm(`Remover a ${label} ${name}?`)) return;
    startTransition(async () => {
      const result = await removePhoto(target).catch(() => ({ error: "Sem conexão. Nada foi alterado." }));
      if ("error" in result) toast.error(result.error);
      else toast.success(target.kind === "logo" ? "Logo removida." : "Foto removida.");
    });
  }

  const photo = (
    <Photo src={preview ?? src} alt="" className={cn(pending && "opacity-50", photoClassName)}>
      {children}
    </Photo>
  );
  const file = (
    <input
      ref={input}
      type="file"
      accept="image/*"
      hidden
      onChange={(e) => {
        choose(e.target.files?.[0]);
        e.target.value = ""; // escolher o mesmo arquivo de novo também conta
      }}
    />
  );

  if (compact) {
    return (
      <span className="relative shrink-0">
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={pending}
          aria-label={`${src ? "Trocar" : "Adicionar"} a foto ${name}`}
          className="t-press block rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {photo}
          <span className="absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full border bg-background text-muted-foreground">
            {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Camera className="size-3.5" />}
          </span>
        </button>
        {file}
      </span>
    );
  }

  return (
    <div className="flex items-center gap-4">
      {photo}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-11 gap-2" disabled={pending} onClick={() => input.current?.click()}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
          {src ? `Trocar ${label}` : `Escolher ${label}`}
        </Button>
        {src && (
          <Button type="button" variant="ghost" className="h-11" disabled={pending} onClick={remove}>
            Remover
          </Button>
        )}
      </div>
      {file}
    </div>
  );
}
