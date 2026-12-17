import { describe, expect, it, vi } from "vitest";

// O módulo importa o client de admin, que exige variáveis de ambiente só ao ser chamado.
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

import { readPendingSignup } from "./provision";

const valid = {
  fullName: "Zé",
  barbershopName: "Barbearia do Zé",
  phone: "43991045329",
  takesAppointments: true,
  referralCode: null,
};

describe("readPendingSignup", () => {
  it("lê os dados guardados no cadastro", () => {
    expect(readPendingSignup({ pending_signup: valid })).toEqual(valid);
  });

  it("devolve null sem cadastro pendente (conta antiga ou já provisionada)", () => {
    expect(readPendingSignup({})).toBeNull();
    expect(readPendingSignup(null)).toBeNull();
    expect(readPendingSignup(undefined)).toBeNull();
    expect(readPendingSignup({ pending_signup: null })).toBeNull();
  });

  it("recusa dados incompletos ou de tipo errado", () => {
    expect(readPendingSignup({ pending_signup: { ...valid, barbershopName: undefined } })).toBeNull();
    expect(readPendingSignup({ pending_signup: { ...valid, takesAppointments: "sim" } })).toBeNull();
    expect(readPendingSignup({ pending_signup: "texto" })).toBeNull();
  });
});
