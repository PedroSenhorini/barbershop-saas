"use client";

import Link from "next/link";
import { useActionState, useSyncExternalStore } from "react";
import { Loader2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveNewPassword } from "./actions";

// O Supabase devolve os tokens no "#" do endereço, que só o navegador enxerga.
const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

export default function NewPasswordPage() {
  const [state, formAction, isPending] = useActionState(saveNewPassword, { error: null });
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => null);
  const params = new URLSearchParams(hash?.slice(1));
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");

  return (
    <div className="flex min-h-dvh items-center justify-center bg-muted/30 px-4">
      <div className="w-full max-w-sm space-y-6">
        <h1 className="text-center text-2xl font-semibold">Criar senha nova</h1>

        {hash === null ? null : accessToken && refreshToken ? (
          <form action={formAction} className="space-y-4 rounded-xl border bg-card p-5">
            <input type="hidden" name="access_token" value={accessToken} />
            <input type="hidden" name="refresh_token" value={refreshToken} />
            <div className="space-y-1.5">
              <Label htmlFor="password">Senha nova</Label>
              <Input id="password" name="password" type="password" autoComplete="new-password" minLength={6} required className="h-11 text-base" />
            </div>
            {state.error && <p className="text-sm text-destructive">{state.error}</p>}
            <Button type="submit" size="lg" className="h-11 w-full text-base" disabled={isPending}>
              {isPending ? <Loader2 className="size-5 animate-spin" /> : "Salvar e entrar"}
            </Button>
          </form>
        ) : (
          <div className="space-y-4 rounded-xl border bg-card p-5 text-center">
            <p className="text-sm">Esse link não vale mais. Peça um novo.</p>
            <Link href="/esqueci-senha" className={buttonVariants({ size: "lg" })}>
              Pedir outro link
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
