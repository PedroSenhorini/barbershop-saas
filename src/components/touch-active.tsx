"use client";

import { useEffect } from "react";

/**
 * O Safari do iPhone só aplica :active (o botão que afunda ao toque) se existir
 * algum ouvinte de toque na página. Este registra um vazio, uma vez.
 */
export function TouchActive() {
  useEffect(() => {
    const noop = () => {};
    document.addEventListener("touchstart", noop, { passive: true });
    return () => document.removeEventListener("touchstart", noop);
  }, []);
  return null;
}
