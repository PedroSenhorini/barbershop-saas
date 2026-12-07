import type { StaffRole } from "@/lib/supabase/types";

/**
 * O que "excluir minha conta" apaga. O único dono leva a barbearia inteira
 * junto (sem dono ninguém administra); barbeiro ou um segundo dono apaga só o
 * próprio acesso.
 */
export function deletionScope(role: StaffRole, otherActiveOwners: number): "barbearia" | "acesso" {
  return role === "owner" && otherActiveOwners === 0 ? "barbearia" : "acesso";
}

/** Confirmação digitando o nome da barbearia (sem ligar para maiúsculas e espaços nas pontas). */
export function confirmsName(typed: string, name: string) {
  const norm = (v: string) => v.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
  return norm(typed) === norm(name) && norm(name).length > 0;
}
