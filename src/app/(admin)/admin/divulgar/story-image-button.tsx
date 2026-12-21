"use client";

import { ImageDown } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * Baixa a imagem do QR e, no celular, abre o menu de compartilhar (WhatsApp,
 * Instagram...) com ela já anexada. Sem suporte a compartilhar arquivo
 * (computador), apenas baixa.
 */
export function StoryImageButton({ slug }: { slug: string }) {
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      const res = await fetch("/admin/divulgar/imagem");
      if (!res.ok) throw new Error("falha");
      const blob = await res.blob();
      const file = new File([blob], `agende-${slug}.png`, { type: "image/png" });

      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          return;
        } catch (err) {
          if ((err as Error).name === "AbortError") return; // a pessoa fechou o menu
        }
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.click();
      URL.revokeObjectURL(url);
      toast.success("Imagem baixada.");
    } catch {
      toast.error("Não foi possível gerar a imagem agora. Tente de novo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="outline" className="h-10 gap-2" onClick={run} disabled={busy}>
      <ImageDown className="size-4" />
      {busy ? "Gerando..." : "Imagem para status"}
    </Button>
  );
}
