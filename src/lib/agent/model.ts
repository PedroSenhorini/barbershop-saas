import { createGroq } from "@ai-sdk/groq";
import { APICallError, wrapLanguageModel, type LanguageModel } from "ai";

/**
 * Qual IA o agente usa. Com GROQ_API_KEY, a Groq (plano grátis, sem cartão);
 * sem ela, o AI_MODEL do AI Gateway da Vercel (pago).
 *
 * O limite grátis da Groq é por modelo (dez/2026: 10 pedidos por minuto, 100
 * por dia, 8 mil tokens por minuto), então dois modelos dão o dobro de folga.
 */
const GROQ_PRIMARY = "openai/gpt-oss-120b";
const GROQ_BACKUP = "openai/gpt-oss-20b";

type Model = ReturnType<typeof wrapLanguageModel>;

/** Chave errada ou sem acesso falha igual nos dois modelos: não adianta trocar. */
function worthSwitching(err: unknown) {
  return APICallError.isInstance(err) && err.statusCode !== 401 && err.statusCode !== 403;
}

/**
 * Se o modelo principal recusar a chamada (limite estourado, fora do ar), a
 * MESMA chamada vai para o reserva. A troca é por chamada, não por conversa:
 * as ferramentas que já rodaram (ex.: agendar) não rodam de novo.
 */
export function withBackup(primary: Model, backup: Model) {
  return wrapLanguageModel({
    model: primary,
    middleware: {
      specificationVersion: "v4",
      wrapGenerate: async ({ doGenerate, params }) => {
        try {
          return await doGenerate();
        } catch (err) {
          if (!worthSwitching(err)) throw err;
          console.warn(`[agente] modelo principal recusou (${(err as APICallError).statusCode ?? "sem status"}); usando o reserva`);
          return backup.doGenerate(params);
        }
      },
    },
  });
}

/** O modelo do agente, ou null se nenhuma IA está configurada. */
export function agentModel(): LanguageModel | null {
  const apiKey = process.env.GROQ_API_KEY;
  if (apiKey) {
    const groq = createGroq({ apiKey });
    return withBackup(groq(GROQ_PRIMARY), groq(GROQ_BACKUP));
  }
  return process.env.AI_MODEL || null;
}

/** Só a Groq lê isto: raciocínio curto gasta menos do limite por minuto. */
export const AGENT_PROVIDER_OPTIONS = { groq: { reasoningEffort: "low" } };
