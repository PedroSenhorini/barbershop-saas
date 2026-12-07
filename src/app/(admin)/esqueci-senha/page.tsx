"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Honeypot, Turnstile } from "@/components/anti-spam";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestPasswordReset } from "./actions";

export default function ForgotPasswordPage() {
  const [state, formAction, isPending] = useActionState(requestPasswordReset, { error: null });

  return (
    <div className="flex min-h-dvh items-center justify-center bg-muted/30 px-4">
      <div className="w-full max-w-sm space-y-6">
        <h1 className="text-center text-2xl font-semibold">Esqueci minha senha</h1>

        {state.sent ? (
          <p className="rounded-xl border bg-card p-5 text-sm">
            Se houver uma conta com esse e-mail, você vai receber um link para criar uma senha nova. Olhe também o spam.
          </p>
        ) : (
          <form action={formAction} className="space-y-4 rounded-xl border bg-card p-5">
            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail da conta</Label>
              <Input id="email" name="email" type="email" autoComplete="email" required autoFocus className="h-11 text-base" />
            </div>
            <Honeypot />
            <Turnstile key={state.attempt ?? 0} />
            {state.error && <p className="text-sm text-destructive">{state.error}</p>}
            <Button type="submit" size="lg" className="h-11 w-full text-base" disabled={isPending}>
              {isPending ? <Loader2 className="size-5 animate-spin" /> : "Enviar link"}
            </Button>
          </form>
        )}

        <p className="text-center text-sm text-muted-foreground">
          É barbeiro da equipe? O dono também pode trocar sua senha na tela Equipe.
        </p>
        <p className="text-center text-sm">
          <Link href="/login" className="inline-flex min-h-11 items-center font-medium text-primary hover:underline">
            Voltar para o login
          </Link>
        </p>
      </div>
    </div>
  );
}
