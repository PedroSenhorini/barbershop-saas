"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { resendConfirmation } from "@/app/(admin)/cadastro/actions";

/** Pede um novo link de confirmação por e-mail. Usado no cadastro e no login. */
export function ResendConfirmation({ email }: { email: string }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full text-base"
        disabled={pending}
        onClick={() => start(async () => setResult(await resendConfirmation(email)))}
      >
        {pending ? <Loader2 className="size-5 animate-spin" /> : "Reenviar e-mail de confirmação"}
      </Button>
      {result && (
        <p role="status" className={result.ok ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>
          {result.message}
        </p>
      )}
    </div>
  );
}
