import { createGroq } from "@ai-sdk/groq";
import { APICallError, wrapLanguageModel, type LanguageModel } from "ai";

/**
 * Qual IA o agente usa. Com GROQ_API_KEY, a Groq (plano grátis, sem cartão);
 * sem ela, o AI_MODEL do AI Gateway da Vercel (pago).
 *
 * O limite grátis da Groq é por modelo (dez/2026: 10 pedidos por minuto, 100
 * por dia, 8 mil tokens por minuto), então dois modelos dão o dobro de folga. O Qwen
 * vem primeiro porque seguiu melhor as instruções (npm run test:ia); ele é
 * "preview" na Groq: se sair do ar, o outro assume. O gpt-oss-20b ficou de fora:
 * no teste, disse ao cliente que anotou a presença sem ter anotado.
 */
const GROQ_MODELS = ["qwen/qwen3.8-27b", "openai/gpt-oss-120b"];

type Model = ReturnType<typeof wrapLanguageModel>;

/** Chave errada ou sem acesso falha igual nos dois modelos: não adianta trocar. */
function worthSwitching(err: unknown) {
  return APICallError.isInstance(err) && err.statusCode !== 401 && err.statusCode !== 403;
}

/**
 * Se o modelo principal recusar a chamada (limite, fora do ar, ferramenta malformada), a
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
    return GROQ_MODELS.map((id) => groq(id) as Model).reduceRight((backup, primary) => withBackup(primary, backup));
  }
  return process.env.AI_MODEL || null;
}

/** Só a Groq lê isto: raciocínio curto gasta menos do limite por minuto. */
export const AGENT_PROVIDER_OPTIONS = { groq: { reasoningEffort: "low" } };
