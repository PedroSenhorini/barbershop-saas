"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Foto com reserva: sem foto (ou se ela não carregar) aparece o conteúdo de
 * dentro, como a tesoura ou as iniciais. O tamanho e o formato vêm da classe.
 */
export function Photo({
  src,
  alt,
  className,
  children,
}: {
  src: string | null;
  alt: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const show = src && failed !== src;
  return (
    <span className={cn("flex shrink-0 items-center justify-center overflow-hidden", className)}>
      {show ? (
        // A imagem já sai do navegador do dono com 512 px: não precisa do otimizador da Vercel.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          className="size-full object-cover"
          draggable={false}
          onError={() => setFailed(src)}
          // Falhou antes de o React ligar: o onError não chega a disparar.
          ref={(img) => {
            if (img?.complete && img.naturalWidth === 0) setFailed(src);
          }}
        />
      ) : (
        children
      )}
    </span>
  );
}
