"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 px-6 text-center">
      <h2 className="text-xl font-semibold">Algo deu errado</h2>
      <p className="max-w-sm text-sm text-muted-foreground">Confira a internet e tente de novo. Se continuar, fale com o suporte.</p>
      <Button size="lg" className="h-11 px-6 text-base" onClick={() => retry()}>
        Tentar de novo
      </Button>
    </div>
  );
}
