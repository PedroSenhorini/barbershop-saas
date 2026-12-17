"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteAccount } from "./actions";

export function DeleteAccountForm({ shopName }: { shopName: string | null }) {
  const [state, formAction, isPending] = useActionState(deleteAccount, { error: null });

  return (
    <form action={formAction} className="space-y-3">
      {shopName && (
        <div className="space-y-1.5">
          <Label htmlFor="confirm">
            <span>
              Para confirmar, digite <b>{shopName}</b>
            </span>
          </Label>
          <Input id="confirm" name="confirm" required autoComplete="off" className="h-11 text-base" />
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="password">Sua senha</Label>
        {/* new-password: o navegador não oferece a senha salva, então ela precisa ser digitada. */}
        <Input id="password" name="password" type="password" autoComplete="new-password" required className="h-11 text-base" />
      </div>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" variant="destructive" className="h-11 w-full text-base" disabled={isPending}>
        {isPending ? <Loader2 className="size-5 animate-spin" /> : shopName ? "Excluir a barbearia e minha conta" : "Excluir minha conta"}
      </Button>
    </form>
  );
}
