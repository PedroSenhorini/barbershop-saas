"use client";

import { useTransition } from "react";
import { KeyRound, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { initials } from "@/lib/format";
import type { StaffUser } from "@/lib/supabase/types";
import { removeStaffMember, resetStaffPassword, setTakesAppointments } from "./actions";

export function StaffRow({ member, isSelf }: { member: StaffUser; isSelf: boolean }) {
  const [pending, startTransition] = useTransition();

  function toggle(value: boolean) {
    startTransition(async () => {
      const result = await setTakesAppointments(member.id, value);
      if ("error" in result) toast.error(result.error);
    });
  }

  function changePassword() {
    const password = window.prompt(`Senha nova de ${member.full_name} (mínimo 6 caracteres):`);
    if (password === null) return;
    startTransition(async () => {
      const result = await resetStaffPassword(member.id, password);
      if ("error" in result) toast.error(result.error);
      else toast.success("Senha trocada. Passe a nova para o barbeiro.");
    });
  }

  function remove() {
    if (!window.confirm(`Remover ${member.full_name} da equipe? Ele perde o acesso ao painel.`)) {
      return;
    }
    startTransition(async () => {
      const result = await removeStaffMember(member.id);
      if ("error" in result) toast.error(result.error);
      else toast.success("Removido da equipe.");
    });
  }

  return (
    <li className="flex items-center gap-3 rounded-xl border bg-card p-3">
      <Avatar>
        <AvatarFallback>{initials(member.full_name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">
          {member.full_name} {isSelf && <span className="text-muted-foreground">(você)</span>}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <Badge variant="outline">{member.role === "owner" ? "Dono" : "Barbeiro"}</Badge>
          <label className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground md:min-h-0">
            <input
              type="checkbox"
              className="size-5 accent-primary md:size-4"
              checked={member.takes_appointments}
              disabled={pending}
              onChange={(e) => toggle(e.target.checked)}
            />
            Atende clientes
          </label>
        </div>
      </div>
      {!isSelf && member.role === "barber" && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Trocar a senha de ${member.full_name}`}
          disabled={pending}
          onClick={changePassword}
        >
          <KeyRound className="size-4 text-muted-foreground" />
        </Button>
      )}
      {!isSelf && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Remover ${member.full_name}`}
          disabled={pending}
          onClick={remove}
        >
          <Trash2 className="size-4 text-muted-foreground" />
        </Button>
      )}
    </li>
  );
}
