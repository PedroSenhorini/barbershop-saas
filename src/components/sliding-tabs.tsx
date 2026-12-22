"use client";

import { useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export type SlidingTab<T extends string> = { value: T; label: string; icon?: React.ReactNode };

/**
 * Abas com a pílula que desliza até a opção escolhida (transitions-ds, "Tabs
 * sliding"). O JS só mede a aba ativa e escreve posição e largura; o CSS faz a
 * animação. Na primeira pintura e ao redimensionar a pílula pula direto, sem
 * animar. Com "reduzir movimento" ela também pula.
 */
export function SlidingTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: SlidingTab<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);

  useLayoutEffect(() => {
    const el = bar.current;
    const p = pill.current;
    if (!el || !p) return;
    const move = (animate: boolean) => {
      const tab = el.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!tab) return;
      if (!animate) p.style.transition = "none";
      p.style.transform = `translateX(${tab.offsetLeft}px)`;
      p.style.width = `${tab.offsetWidth}px`;
      if (!animate) {
        void p.offsetWidth;
        p.style.transition = "";
      }
    };
    move(placed.current);
    placed.current = true;
    const ro = new ResizeObserver(() => move(false));
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);

  return (
    <div ref={bar} role="tablist" aria-label={label} className="relative flex rounded-lg border bg-card p-0.5">
      <span
        ref={pill}
        aria-hidden
        className="t-tabs-pill pointer-events-none absolute top-0.5 bottom-0.5 left-0 w-0 rounded-md bg-primary"
      />
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={cn(
              "t-tab t-press relative z-10 flex h-11 items-center gap-1.5 rounded-md px-3.5 text-sm font-medium md:h-8 md:px-3",
              active ? "text-primary-foreground" : "text-muted-foreground",
            )}
          >
            {tab.icon}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
