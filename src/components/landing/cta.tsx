import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Botões da página inicial. Um só jeito de responder ao toque: sobe 1px no
 * hover, afunda no clique e a seta desliza. Fora da landing continua valendo
 * o Button do app.
 */
type Variant = "primary" | "outline" | "onPrimary" | "ghostLight" | "light";
type Size = "md" | "sm";

const BASE =
  "group/cta relative inline-flex items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap select-none outline-none transition-[transform,box-shadow,background-color,border-color,color] duration-200 ease-out focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-0 active:scale-[0.97]";

const VARIANT: Record<Variant, string> = {
  primary:
    "bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_10px_24px_-14px_var(--primary)] hover:-translate-y-px hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.24),0_18px_30px_-14px_var(--primary)]",
  outline:
    "border border-foreground/15 text-foreground hover:-translate-y-px hover:border-foreground/35 hover:bg-foreground/[0.04]",
  light:
    "bg-white text-[#0a2216] shadow-[0_10px_24px_-14px_rgb(0_0_0/0.5)] hover:-translate-y-px hover:shadow-[0_18px_30px_-14px_rgb(0_0_0/0.55)]",
  ghostLight:
    "border border-white/30 text-white hover:-translate-y-px hover:border-white/60 hover:bg-white/10",
  onPrimary:
    "bg-primary-foreground text-primary shadow-[0_10px_24px_-14px_rgb(0_0_0/0.5)] hover:-translate-y-px hover:shadow-[0_18px_30px_-14px_rgb(0_0_0/0.55)]",
};

const SIZE: Record<Size, string> = {
  md: "h-12 px-6 text-[15px] max-md:min-h-12",
  sm: "h-9 px-4 text-sm max-md:min-h-11",
};

export function ctaClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(BASE, VARIANT[variant], SIZE[size], className);
}

export function CtaLink({
  href,
  variant = "primary",
  size = "md",
  arrow = false,
  className,
  children,
}: {
  href: string;
  variant?: Variant;
  size?: Size;
  arrow?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={ctaClass(variant, size, className)}>
      {children}
      {arrow && (
        <ArrowRight className="size-4 transition-transform duration-200 group-hover/cta:translate-x-0.5" aria-hidden />
      )}
    </Link>
  );
}
