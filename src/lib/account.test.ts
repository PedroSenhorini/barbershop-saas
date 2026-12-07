import { describe, expect, it } from "vitest";
import { confirmsName, deletionScope } from "@/lib/account";

describe("excluir conta", () => {
  it("único dono apaga a barbearia inteira", () => {
    expect(deletionScope("owner", 0)).toBe("barbearia");
  });

  it("dono com sócio e barbeiro apagam só o próprio acesso", () => {
    expect(deletionScope("owner", 1)).toBe("acesso");
    expect(deletionScope("barber", 0)).toBe("acesso");
    expect(deletionScope("barber", 2)).toBe("acesso");
  });

  it("confirmação exige o nome da barbearia", () => {
    expect(confirmsName("  navalha de  OURO ", "Navalha de Ouro")).toBe(true);
    expect(confirmsName("Navalha", "Navalha de Ouro")).toBe(false);
    expect(confirmsName("", "")).toBe(false);
  });
});
