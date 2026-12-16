"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { PhoneFrame, phoneFrameClass } from "@/components/phone-frame";
import { cn } from "@/lib/utils";

export type ShowcaseItem = {
  eyebrow: string;
  title: string;
  description: string;
  src: string;
  alt: string;
};

/**
 * "Veja por dentro". No desktop o celular fica parado e a tela dentro dele
 * troca conforme o texto passa pelo meio da janela: a nova tela sobe por cima
 * da anterior, como se o app estivesse rolando. Nada aparece do nada, nada
 * pisca. No celular cada passo traz o seu aparelho, sem efeito.
 */
export function Showcase({ items }: { items: ShowcaseItem[] }) {
  const [active, setActive] = useState(0);
  const steps = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const els = steps.current.filter((el): el is HTMLLIElement => el !== null);
    // Faixa fina no meio da janela: o passo que a cruza é o ativo.
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.index));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <>
      {/* Celular: um aparelho por passo. */}
      <ol className="mt-12 space-y-16 md:hidden">
        {items.map((item) => (
          <li key={item.title} className="space-y-6">
            <StepText item={item} active />
            <PhoneFrame src={item.src} alt={item.alt} className="max-w-[240px]" />
          </li>
        ))}
      </ol>

      {/* Desktop: texto à esquerda, celular fixo à direita. */}
      <div className="mt-16 hidden gap-16 md:grid md:grid-cols-[1fr_auto] lg:gap-28">
        <ol>
          {items.map((item, i) => (
            <li
              key={item.title}
              ref={(el) => {
                steps.current[i] = el;
              }}
              data-index={i}
              className="flex min-h-[72vh] items-center first:min-h-[56vh] last:min-h-[56vh]"
            >
              <div
                className={cn(
                  "relative border-l-2 pl-8 transition-colors duration-500",
                  i === active ? "border-primary" : "border-border",
                )}
              >
                <StepText item={item} active={i === active} />
              </div>
            </li>
          ))}
        </ol>

        <div className="relative">
          <div className="sticky top-[max(5rem,calc(50vh-18rem))] flex flex-col items-center gap-5">
            <div
              className={cn(phoneFrameClass, "w-[min(260px,calc((100vh-12rem)*0.462))] max-w-none overflow-hidden")}
              role="img"
              aria-label={items[active].alt}
            >
              <div className="relative aspect-[780/1688] overflow-hidden rounded-[1.95rem] bg-[#16231c]">
                {items.map((item, i) => (
                  <Image
                    key={item.src}
                    src={item.src}
                    alt=""
                    aria-hidden
                    fill
                    sizes="260px"
                    className={cn(
                      "object-cover transition-transform duration-[900ms] ease-[cubic-bezier(0.65,0,0.35,1)]",
                      i > active ? "translate-y-full" : "translate-y-0",
                    )}
                    style={{ zIndex: i }}
                  />
                ))}
              </div>
            </div>
            <p className="font-mono text-xs tabular-nums tracking-widest text-muted-foreground" aria-hidden>
              {String(active + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}
            </p>
          </div>
        </div>
      </div>
    </>
  );
}

function StepText({ item, active }: { item: ShowcaseItem; active: boolean }) {
  return (
    <div className="max-w-md space-y-3">
      <p className="text-sm font-medium text-primary">{item.eyebrow}</p>
      <h3
        className={cn(
          "text-3xl font-semibold tracking-tight text-balance transition-colors duration-500",
          active ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {item.title}
      </h3>
      <p className="text-base leading-relaxed text-muted-foreground">{item.description}</p>
    </div>
  );
}
