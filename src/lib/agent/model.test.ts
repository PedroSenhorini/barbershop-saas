import { APICallError, generateText, isStepCount, tool } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { agentModel, withBackup } from "@/lib/agent/model";

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};
const text = (t: string) => ({
  content: [{ type: "text" as const, text: t }],
  finishReason: { unified: "stop" as const, raw: "stop" },
  usage,
  warnings: [],
});
const callTool = {
  content: [{ type: "tool-call" as const, toolCallId: "1", toolName: "agendar", input: "{}" }],
  finishReason: { unified: "tool-calls" as const, raw: "tool_calls" },
  usage,
  warnings: [],
};
const refused = (statusCode: number) =>
  new APICallError({ message: "recusado", url: "https://x.test", requestBodyValues: {}, statusCode });

beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("withBackup", () => {
  it("limite estourado no principal: o reserva responde", async () => {
    const primary = new MockLanguageModelV4({ doGenerate: async () => { throw refused(429); } });
    const backup = new MockLanguageModelV4({ doGenerate: async () => text("oi") });
    const result = await generateText({ model: withBackup(primary, backup), prompt: "a", maxRetries: 0 });
    expect(result.text).toBe("oi");
  });

  it("chave errada: não tenta o reserva", async () => {
    const primary = new MockLanguageModelV4({ doGenerate: async () => { throw refused(401); } });
    const backup = new MockLanguageModelV4({ doGenerate: async () => text("oi") });
    await expect(generateText({ model: withBackup(primary, backup), prompt: "a", maxRetries: 0 })).rejects.toThrow();
    expect(backup.doGenerateCalls).toHaveLength(0);
  });

  it("limite estourado depois de agendar: não agenda de novo", async () => {
    let calls = 0;
    const primary = new MockLanguageModelV4({
      doGenerate: async () => {
        if (calls++ === 0) return callTool;
        throw refused(429);
      },
    });
    const backup = new MockLanguageModelV4({ doGenerate: async () => text("Agendado!") });
    const agendar = vi.fn(async () => ({ ok: true }));
    const result = await generateText({
      model: withBackup(primary, backup),
      prompt: "a",
      maxRetries: 0,
      tools: { agendar: tool({ inputSchema: z.object({}), execute: agendar }) },
      stopWhen: isStepCount(5),
    });
    expect(result.text).toBe("Agendado!");
    expect(agendar).toHaveBeenCalledTimes(1);
  });
});

describe("agentModel", () => {
  it("com GROQ_API_KEY usa a Groq, mesmo com AI_MODEL definido", () => {
    vi.stubEnv("GROQ_API_KEY", "teste");
    vi.stubEnv("AI_MODEL", "anthropic/qualquer");
    expect(agentModel()).toMatchObject({ modelId: "openai/gpt-oss-120b" });
  });

  it("sem ela, usa o AI_MODEL; sem nenhum, null", () => {
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("AI_MODEL", "anthropic/qualquer");
    expect(agentModel()).toBe("anthropic/qualquer");
    vi.stubEnv("AI_MODEL", "");
    expect(agentModel()).toBeNull();
  });
});
