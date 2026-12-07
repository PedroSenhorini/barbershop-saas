import { describe, expect, it } from "vitest";
import {
  DAILY_AGENT_LIMIT,
  canSendRemindersAt,
  decideInbound,
  exceededDailyLimit,
  reminderWindow,
  replyWaitMs,
  typingDelayMs,
} from "@/lib/agent/limits";

const base = { duplicate: false, kind: "text" as const, agentEnabled: true, mode: "agente" as const, mediaNoticeSent: false };

describe("decideInbound", () => {
  it("mensagem repetida (mesmo external_id) é ignorada: nada de responder de novo", () => {
    expect(decideInbound({ ...base, duplicate: true })).toBe("ignorar");
    // Mesmo em modo humano ou com mídia, a repetida não faz nada.
    expect(decideInbound({ ...base, duplicate: true, kind: "media" })).toBe("ignorar");
  });

  it("texto novo com agente ligado: responde", () => {
    expect(decideInbound(base)).toBe("responder");
  });

  it("agente desligado ou conversa com o barbeiro: só guarda", () => {
    expect(decideInbound({ ...base, agentEnabled: false })).toBe("so_guardar");
    expect(decideInbound({ ...base, mode: "humano" })).toBe("so_guardar");
  });

  it("áudio/imagem: avisa uma vez só", () => {
    expect(decideInbound({ ...base, kind: "media" })).toBe("aviso_midia");
    expect(decideInbound({ ...base, kind: "media", mediaNoticeSent: true })).toBe("so_guardar");
  });
});

describe("ritmo", () => {
  it("espera completar 3 s desde a última resposta do agente", () => {
    expect(replyWaitMs(null, 10_000)).toBe(0);
    expect(replyWaitMs(9_000, 10_000)).toBe(2_000);
    expect(replyWaitMs(1_000, 10_000)).toBe(0);
  });

  it(`passa para a equipe ao chegar em ${DAILY_AGENT_LIMIT} respostas no dia`, () => {
    expect(exceededDailyLimit(DAILY_AGENT_LIMIT - 1)).toBe(false);
    expect(exceededDailyLimit(DAILY_AGENT_LIMIT)).toBe(true);
  });

  it("'digitando…' entre 1,5 s e 6 s", () => {
    expect(typingDelayMs("oi")).toBe(1_500);
    expect(typingDelayMs("x".repeat(80))).toBe(3_600);
    expect(typingDelayMs("x".repeat(1_000))).toBe(6_000);
  });
});

describe("lembretes", () => {
  it("nunca entre 21h e 8h", () => {
    expect(canSendRemindersAt(7)).toBe(false);
    expect(canSendRemindersAt(8)).toBe(true);
    expect(canSendRemindersAt(20)).toBe(true);
    expect(canSendRemindersAt(21)).toBe(false);
  });

  it("janela é o dia de amanhã inteiro no fuso da barbearia", () => {
    const { from, to } = reminderWindow(Date.UTC(2026, 10, 30, 13), "America/Sao_Paulo");
    expect(from.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(to.toISOString()).toBe("2026-12-02T03:00:00.000Z");
  });

  it("perto da meia-noite UTC, 'amanhã' segue o dia local", () => {
    // 01h UTC de 01/12 ainda é 30/11 em São Paulo.
    const { from } = reminderWindow(Date.UTC(2026, 11, 1, 1), "America/Sao_Paulo");
    expect(from.toISOString()).toBe("2026-12-01T03:00:00.000Z");
  });
});
