import { describe, expect, it } from "vitest";
import {
  isExpired,
  packageErrorMessage,
  pickPackageToUse,
  remainingUses,
  type PackageLike,
} from "./packages";

describe("remainingUses", () => {
  it("desconta o que já foi usado e nunca fica negativo", () => {
    expect(remainingUses({ uses_total: 4 }, 1)).toBe(3);
    expect(remainingUses({ uses_total: 4 }, 9)).toBe(0);
  });
});

describe("isExpired", () => {
  it("vale até o último dia inclusive", () => {
    expect(isExpired("2026-12-20", "2026-12-20")).toBe(false);
    expect(isExpired("2026-12-20", "2026-12-21")).toBe(true);
  });
  it("sem validade nunca vence", () => {
    expect(isExpired(null, "2030-01-01")).toBe(false);
  });
});

describe("packageErrorMessage", () => {
  it("traduz os erros conhecidos e devolve o texto padrão nos outros", () => {
    expect(packageErrorMessage({ code: "23P01" }, "x")).toBe("Esse horário já foi ocupado por outro agendamento.");
    expect(packageErrorMessage({ message: "Pacote vencido" }, "x")).toBe("Esse pacote está vencido.");
    expect(packageErrorMessage({ message: "Pacote sem saldo" }, "x")).toBe("Esse pacote não tem mais sessões.");
    expect(packageErrorMessage({ message: "Pacote de outro serviço" }, "x")).toBe("Esse pacote é de outro serviço.");
    expect(packageErrorMessage({ message: "Pacote cancelado" }, "x")).toBe("Esse pacote foi cancelado.");
    expect(packageErrorMessage({ message: "Pacote de outro cliente" }, "x")).toBe("Esse pacote é de outro cliente.");
    expect(packageErrorMessage({ message: "Atendimento já encerrado" }, "x")).toBe("Esse atendimento já foi encerrado.");
    expect(packageErrorMessage({ message: "Modelo de pacote indisponível" }, "x")).toBe("Esse modelo de pacote não está disponível.");
    expect(packageErrorMessage({ message: "Sem permissão" }, "x")).toBe("Apenas o dono pode fazer isso.");
    expect(packageErrorMessage({ message: "Data inválida" }, "x")).toContain("Data inválida");
    expect(packageErrorMessage({ message: "algo inesperado" }, "Não foi possível.")).toBe("Não foi possível.");
  });
});

describe("pickPackageToUse", () => {
  const base = (over: Partial<PackageLike>): PackageLike => ({
    id: "a",
    service_id: "corte",
    status: "ativo",
    uses_total: 4,
    expires_on: null,
    ...over,
  });
  const today = "2026-12-17";

  it("escolhe o que vence antes e deixa o sem validade por último", () => {
    const list = [
      base({ id: "sem-validade" }),
      base({ id: "vence-tarde", expires_on: "2027-03-01" }),
      base({ id: "vence-cedo", expires_on: "2026-12-30" }),
    ];
    expect(pickPackageToUse(list, {}, "corte", today)?.id).toBe("vence-cedo");
  });

  it("ignora cancelado, vencido, sem saldo e serviço diferente", () => {
    const list = [
      base({ id: "cancelado", status: "cancelado" }),
      base({ id: "vencido", expires_on: "2026-12-16" }),
      base({ id: "zerado", uses_total: 2 }),
      base({ id: "outro", service_id: "barba" }),
    ];
    expect(pickPackageToUse(list, { zerado: 2 }, "corte", today)).toBeNull();
  });

  it("aceita o pacote que vence hoje", () => {
    const list = [base({ id: "hoje", expires_on: today })];
    expect(pickPackageToUse(list, {}, "corte", today)?.id).toBe("hoje");
  });
});
