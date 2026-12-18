import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Símbolo do Talco: um T cuja barra é um poste de barbearia. É o mesmo desenho
 * dos ícones do app (src/app/icon.png e public/icons). O tamanho vem de
 * className (size-6, size-12...); as cores são fixas de propósito, para o
 * símbolo ser igual no tema claro e no escuro.
 */
export function TalcoMark({ className }: { className?: string }) {
  const clip = useId();
  return (
    <svg
      viewBox="0 0 512 512"
      className={cn("shrink-0", className)}
      role="img"
      aria-label="Talco"
    >
      <defs>
        <clipPath id={clip}>
          <rect x="112" y="120" width="288" height="96" rx="48" />
        </clipPath>
      </defs>
      <rect width="512" height="512" rx="112" fill="#15603a" />
      <g clipPath={`url(#${clip})`}>
        <rect x="112" y="120" width="288" height="96" fill="#fff" />
        <g transform="rotate(-35 256 168)" fill="#7ddba3">
          <rect x="40" y="60" width="440" height="30" />
          <rect x="40" y="120" width="440" height="30" />
          <rect x="40" y="180" width="440" height="30" />
          <rect x="40" y="240" width="440" height="30" />
        </g>
      </g>
      <rect x="214" y="194" width="84" height="200" rx="42" fill="#fff" />
    </svg>
  );
}
