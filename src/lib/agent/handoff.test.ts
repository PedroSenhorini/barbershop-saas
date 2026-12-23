import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ markHandedOff: vi.fn(), notifyHandoff: vi.fn() }));
vi.mock("@/lib/agent/store", () => ({ markHandedOff: m.markHandedOff }));
vi.mock("@/lib/push-send", () => ({ notifyHandoff: m.notifyHandoff }));

import { handOff } from "@/lib/agent/handoff";

const conversation = { id: "c1", barbershop_id: "b1", customer_name: "João" };

describe("handOff", () => {
  beforeEach(() => vi.clearAllMocks());

  it("passa a conversa e avisa o dono", async () => {
    m.markHandedOff.mockResolvedValue(true);
    await handOff(conversation, "Cliente pediu uma pessoa");
    expect(m.markHandedOff).toHaveBeenCalledWith("c1", "Cliente pediu uma pessoa");
    expect(m.notifyHandoff).toHaveBeenCalledExactlyOnceWith({
      barbershopId: "b1",
      conversationId: "c1",
      customerName: "João",
      reason: "Cliente pediu uma pessoa",
    });
  });

  it("se já estava com a equipe, não avisa de novo", async () => {
    m.markHandedOff.mockResolvedValue(false);
    await handOff(conversation, "Cliente mandou áudio");
    expect(m.notifyHandoff).not.toHaveBeenCalled();
  });
});
