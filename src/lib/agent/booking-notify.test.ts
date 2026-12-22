import { beforeEach, describe, expect, it, vi } from "vitest";
import { NOTICE_LIMITS } from "@/lib/agent/limits";

const m = vi.hoisted(() => ({
  sendText: vi.fn(),
  upsertConversation: vi.fn(),
  insertMessage: vi.fn(),
  getConnection: vi.fn(),
  hitRateLimit: vi.fn(),
  notifyNoticesPaused: vi.fn(),
}));

// Fora de uma requisição o `after` lança; aqui guardamos a promessa para esperar.
const pending: Promise<unknown>[] = [];
vi.mock("next/server", () => ({ after: (fn: () => Promise<unknown>) => pending.push(fn()) }));
vi.mock("@/lib/evolution", () => ({ sendText: m.sendText }));
vi.mock("@/lib/agent/store", () => ({
  getConnection: m.getConnection,
  insertMessage: m.insertMessage,
  upsertConversation: m.upsertConversation,
}));
vi.mock("@/lib/rate-limit", () => ({ hitRateLimit: m.hitRateLimit }));
vi.mock("@/lib/push-send", () => ({ notifyNoticesPaused: m.notifyNoticesPaused }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const row =
        table === "appointments"
          ? {
              id: "a1",
              barbershop_id: "shop1",
              customer_name: "Ana Lima",
              customer_phone: "43999990000",
              scheduled_at: "2026-12-23T18:00:00Z",
              public_token: "tok",
              service: { name: "Corte" },
              barber: { full_name: "Pedro" },
            }
          : { name: "Barbearia Modelo", timezone: "America/Sao_Paulo" };
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: row }),
        then: (resolve: (v: { count: number }) => void) => resolve({ count: 1 }),
      };
      return query;
    },
  }),
}));

import { notifyBookingWhatsApp, type BookingNotice } from "./booking-notify";

async function notify(kind: BookingNotice["kind"]) {
  notifyBookingWhatsApp({ appointmentId: "a1", kind });
  await Promise.all(pending.splice(0));
}

/** Responde "estourou" só para os limites informados. */
const block = (...scopes: string[]) =>
  m.hitRateLimit.mockImplementation(async (rule: { scope: string }) => (scopes.includes(rule.scope) ? "blocked" : "ok"));
const scopesHit = () => m.hitRateLimit.mock.calls.map(([rule]) => rule.scope);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  m.getConnection.mockResolvedValue({ status: "conectado", instance_name: "shop1" });
  m.upsertConversation.mockResolvedValue({ id: "c1", barbershop_id: "shop1", remote_jid: "5543999990000@s.whatsapp.net" });
  m.sendText.mockResolvedValue({ ok: true, data: { externalId: "x1" } });
  block();
});

describe("aviso de pedido recebido", () => {
  it("dentro dos limites: envia e grava", async () => {
    await notify("received");
    expect(m.sendText).toHaveBeenCalledOnce();
    expect(m.insertMessage).toHaveBeenCalledOnce();
    expect(m.notifyNoticesPaused).not.toHaveBeenCalled();
  });

  it("conta do mais específico para o mais geral", async () => {
    await notify("received");
    expect(scopesHit()).toEqual([
      NOTICE_LIMITS.phoneDay.scope,
      NOTICE_LIMITS.shopHour.scope,
      NOTICE_LIMITS.shopDay.scope,
    ]);
  });

  it("telefone repetido: não envia, não cria conversa e não gasta a cota da barbearia", async () => {
    block(NOTICE_LIMITS.phoneDay.scope);
    await notify("received");
    expect(m.sendText).not.toHaveBeenCalled();
    expect(m.upsertConversation).not.toHaveBeenCalled();
    expect(scopesHit()).toEqual([NOTICE_LIMITS.phoneDay.scope]);
    expect(m.notifyNoticesPaused).not.toHaveBeenCalled();
  });

  it.each([NOTICE_LIMITS.shopHour.scope, NOTICE_LIMITS.shopDay.scope])(
    "teto da barbearia (%s): não envia e avisa o dono",
    async (scope) => {
      block(scope);
      await notify("received");
      expect(m.sendText).not.toHaveBeenCalled();
      expect(m.upsertConversation).not.toHaveBeenCalled();
      expect(m.notifyNoticesPaused).toHaveBeenCalledExactlyOnceWith("shop1");
    },
  );

  it("o dono é avisado uma vez só por dia", async () => {
    block(NOTICE_LIMITS.shopDay.scope, NOTICE_LIMITS.ownerAlert.scope);
    await notify("received");
    expect(m.notifyNoticesPaused).not.toHaveBeenCalled();
  });

  it("contador fora do ar: não envia, e isso não é teto (não avisa o dono)", async () => {
    m.hitRateLimit.mockResolvedValue("error");
    await notify("received");
    expect(m.sendText).not.toHaveBeenCalled();
    expect(m.notifyNoticesPaused).not.toHaveBeenCalled();
  });

  it("WhatsApp desconectado: nem conta", async () => {
    m.getConnection.mockResolvedValue({ status: "desconectado", instance_name: "shop1" });
    await notify("received");
    expect(m.hitRateLimit).not.toHaveBeenCalled();
    expect(m.sendText).not.toHaveBeenCalled();
  });
});

describe("confirmação e recusa (toque do barbeiro)", () => {
  it.each(["confirmed", "declined"] as const)("%s sai sempre e não gasta cota", async (kind) => {
    m.hitRateLimit.mockResolvedValue("blocked");
    await notify(kind);
    expect(m.sendText).toHaveBeenCalledOnce();
    expect(m.hitRateLimit).not.toHaveBeenCalled();
  });
});
