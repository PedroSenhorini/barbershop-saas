import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  connectionState: vi.fn(),
  configured: vi.fn(),
  getConnection: vi.fn(),
  markConnectionDown: vi.fn(),
  updateConnection: vi.fn(),
  notifyWhatsAppDown: vi.fn(),
}));
vi.mock("@/lib/evolution", async (original) => ({
  instanceMissing: (await original<typeof import("@/lib/evolution")>()).instanceMissing,
  connectionState: m.connectionState,
  evolutionConfigured: m.configured,
}));
vi.mock("@/lib/agent/store", () => ({
  getConnection: m.getConnection,
  markConnectionDown: m.markConnectionDown,
  updateConnection: m.updateConnection,
}));
vi.mock("@/lib/push-send", () => ({ notifyWhatsAppDown: m.notifyWhatsAppDown }));

import {
  canNotifyAutomatically,
  findProblem,
  refreshConnection,
  reportSendFailure,
  watchConnection,
} from "./connection-health";

const up = {
  barbershop_id: "shop1",
  instance_name: "shop1",
  status: "conectado" as const,
  phone: "5543999990000",
  connected_at: "2026-12-22T10:00:00Z",
  agent_enabled: true,
  updated_at: "2026-12-22T10:00:00Z",
};
const down = { ...up, status: "desconectado" as const };
const open = { ok: true, data: "open" };
const dead = { ok: false, error: "Evolution não respondeu a tempo." };
// Respostas reais, copiadas da Evolution v2.3.8 e da Railway com o serviço parado.
const missing = {
  ok: false,
  status: 404,
  error: 'Evolution 404: {"message":["The \\"shop1\\" instance does not exist"]}',
};
const railwayStopped = {
  ok: false,
  status: 404,
  error: 'Evolution 404: {"status":"error","code":404,"message":"Application not found"}',
};
const ana = { customerName: "Ana", kind: "confirmed" as const, dateIso: "2026-12-23" };

beforeEach(() => {
  vi.clearAllMocks();
  m.configured.mockReturnValue(true);
  m.markConnectionDown.mockResolvedValue(true);
  m.connectionState.mockResolvedValue(open);
});

describe("findProblem", () => {
  it.each([
    ["aberta", open, null],
    ["reconectando", { ok: true, data: "connecting" }, "aparelho"],
    ["servidor novo que não conhece a barbearia", missing, "aparelho"],
    ["Railway com o serviço parado (também é 404)", railwayStopped, "servidor"],
    ["sem resposta", dead, "servidor"],
  ])("%s", async (_, state, expected) => {
    m.connectionState.mockResolvedValue(state);
    expect(await findProblem("shop1")).toBe(expected);
  });
});

describe("reportSendFailure", () => {
  it("servidor fora: marca a queda e avisa quem ficou sem mensagem", async () => {
    m.connectionState.mockResolvedValue(dead);
    await reportSendFailure("shop1", "shop1", ana);
    expect(m.markConnectionDown).toHaveBeenCalledWith("shop1");
    expect(m.notifyWhatsAppDown).toHaveBeenCalledExactlyOnceWith("shop1", "servidor", ana);
  });

  it("número inválido com a conexão boa: não é queda", async () => {
    await reportSendFailure("shop1", "shop1", ana);
    expect(m.markConnectionDown).not.toHaveBeenCalled();
    expect(m.notifyWhatsAppDown).not.toHaveBeenCalled();
  });

  it("queda já marcada: outro cliente ainda gera aviso; sem cliente, não repete", async () => {
    m.connectionState.mockResolvedValue(dead);
    m.markConnectionDown.mockResolvedValue(false);
    await reportSendFailure("shop1", "shop1");
    expect(m.notifyWhatsAppDown).not.toHaveBeenCalled();
    await reportSendFailure("shop1", "shop1", ana);
    expect(m.notifyWhatsAppDown).toHaveBeenCalledOnce();
  });

  it("sem as variáveis da Evolution (computador): nunca marca queda", async () => {
    m.configured.mockReturnValue(false);
    await reportSendFailure("shop1", "shop1", ana);
    await watchConnection(up);
    expect(m.markConnectionDown).not.toHaveBeenCalled();
  });

  it("banco fora do ar não derruba quem chamou", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    m.connectionState.mockResolvedValue(dead);
    m.markConnectionDown.mockRejectedValue(new Error("banco"));
    await expect(reportSendFailure("shop1", "shop1", ana)).resolves.toBeUndefined();
  });
});

describe("refreshConnection", () => {
  it("voltou: religa sozinho", async () => {
    const r = await refreshConnection(down);
    expect(r).toEqual({ connection: { ...down, status: "conectado" }, problem: null });
    expect(m.updateConnection).toHaveBeenCalledWith("shop1", { status: "conectado" });
  });

  it("continua fora: diz o motivo e não mexe em nada", async () => {
    m.connectionState.mockResolvedValue(dead);
    expect(await refreshConnection(down)).toEqual({ connection: down, problem: "servidor" });
    expect(m.updateConnection).not.toHaveBeenCalled();
  });

  it("quem desconectou de propósito continua desconectado", async () => {
    await refreshConnection({ ...down, connected_at: null });
    expect(m.connectionState).not.toHaveBeenCalled();
    expect(m.updateConnection).not.toHaveBeenCalled();
  });
});

describe("watchConnection", () => {
  it("um soluço de rede não vira queda", async () => {
    vi.useFakeTimers();
    m.connectionState.mockResolvedValueOnce(dead).mockResolvedValueOnce(open);
    const done = watchConnection(up);
    await vi.runAllTimersAsync();
    await done;
    vi.useRealTimers();
    expect(m.connectionState).toHaveBeenCalledTimes(2);
    expect(m.markConnectionDown).not.toHaveBeenCalled();
  });

  it("fora nas duas vezes: marca e avisa", async () => {
    vi.useFakeTimers();
    m.connectionState.mockResolvedValue(dead);
    const done = watchConnection(up);
    await vi.runAllTimersAsync();
    await done;
    vi.useRealTimers();
    expect(m.notifyWhatsAppDown).toHaveBeenCalledExactlyOnceWith("shop1", "servidor");
  });
});

describe("canNotifyAutomatically (toque em Confirmar)", () => {
  it("conexão boa: pode enviar", async () => {
    m.getConnection.mockResolvedValue(up);
    expect(await canNotifyAutomatically("shop1")).toBe(true);
  });

  it("banco diz conectado, servidor morto: não pode, e marca a queda", async () => {
    m.getConnection.mockResolvedValue(up);
    m.connectionState.mockResolvedValue(dead);
    expect(await canNotifyAutomatically("shop1")).toBe(false);
    expect(m.markConnectionDown).toHaveBeenCalledOnce();
  });

  it("estava caída e voltou: pode enviar", async () => {
    m.getConnection.mockResolvedValue(down);
    expect(await canNotifyAutomatically("shop1")).toBe(true);
  });
});
