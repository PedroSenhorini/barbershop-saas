import { describe, expect, it } from "vitest";
import {
  DAILY_AGENT_LIMIT,
  canSendRemindersAt,
  decideInbound,
  exceededDailyLimit,
  isStaleMessage,
  reminderWindow,
  replyWaitMs,
  SAME_DAY_MIN_LEAD_MS,
  todayReminderWindow,
  typingDelayMs,
} from "@/lib/agent/limits";

const base = { duplicate: false, kind: "text" as const, agentEnabled: true, mode: "agente" as const, mediaNoticeSent: false, stale: false };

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

describe("mensagem que ficou presa numa queda", () => {
  const now = Date.UTC(2026, 11, 23, 15);
  it("velha: só guarda, texto ou mídia", () => {
    expect(decideInbound({ ...base, stale: true })).toBe("so_guardar");
    expect(decideInbound({ ...base, stale: true, kind: "media" })).toBe("so_guardar");
  });
  it("passa de velha depois de 10 minutos; sem horário informado, vale como nova", () => {
    expect(isStaleMessage(now - 9 * 60_000, now)).toBe(false);
    expect(isStaleMessage(now - 11 * 60_000, now)).toBe(true);
    expect(isStaleMessage(null, now)).toBe(false);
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

describe("lembrete do dia", () => {
  const SP = "America/Sao_Paulo";

  it("vai de daqui a 2 horas até o fim do dia local", () => {
    // 10h em São Paulo, 01/12.
    const now = Date.UTC(2026, 11, 1, 13);
    const { from, to } = todayReminderWindow(now, SP);
    expect(from.toISOString()).toBe("2026-12-01T15:00:00.000Z");
    expect(to.toISOString()).toBe("2026-12-02T03:00:00.000Z");
  });

  it("a folga mínima é de 2 horas", () => {
    expect(SAME_DAY_MIN_LEAD_MS).toBe(2 * 60 * 60 * 1000);
  });

  it("perto da meia-noite UTC, hoje segue o dia local", () => {
    // 01h UTC de 01/12 ainda é 30/11 em São Paulo.
    const { to } = todayReminderWindow(Date.UTC(2026, 11, 1, 1), SP);
    expect(to.toISOString()).toBe("2026-12-01T03:00:00.000Z");
  });

  it("tarde da noite a janela fica vazia (início depois do fim)", () => {
    const { from, to } = todayReminderWindow(Date.UTC(2026, 11, 2, 1, 30), SP); // 22h30 local
    expect(from.getTime()).toBeGreaterThanOrEqual(to.getTime());
  });
});
