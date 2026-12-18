import Image from "next/image";
import { cn } from "@/lib/utils";

/** Moldura do aparelho: escura nos dois temas. Exportada para a vitrine que troca a tela por dentro. */
export const phoneFrameClass =
  "mx-auto w-full max-w-[250px] rounded-[2.5rem] border-[7px] border-[#16231c] bg-[#16231c] shadow-[0_24px_48px_-16px_rgba(15,31,23,0.45)]";

/** Tamanho das capturas em public/landing (390x844 a 2x). */
const SHOT = { width: 780, height: 1688 };

/**
 * Moldura de celular em volta de uma captura real do app. A moldura é escura
 * nos dois temas (é o aparelho); a tela dentro mostra o app como ele é.
 */
export function PhoneFrame({
  src,
  alt,
  eager,
  className,
}: {
  src: string;
  alt: string;
  /** Acima da dobra: carrega já, sem esperar rolar. */
  eager?: boolean;
  className?: string;
}) {
  return (
    <div className={cn(phoneFrameClass, "group/phone", className)}>
      <div className="overflow-hidden rounded-[1.95rem]">
      <Image
        src={src}
        alt={alt}
        width={SHOT.width}
        height={SHOT.height}
        sizes="(min-width: 640px) 300px, 290px"
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : "auto"}
        className="block h-auto w-full rounded-[1.95rem] transition-transform duration-500 ease-out group-hover/phone:scale-[1.02]"
      />
      </div>
    </div>
  );
}
