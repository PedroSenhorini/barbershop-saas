import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Política de privacidade" };

/**
 * PREENCHA antes de publicar e peça revisão de quem entende de LGPD. Se o
 * sistema passar a coletar outro dado ou usar outro serviço, atualize aqui.
 */
const COMPANY = {
  name: "[NOME OU RAZÃO SOCIAL]",
  document: "[CPF OU CNPJ]",
  contact: "[E-MAIL DE CONTATO]",
  updatedAt: "7 de dezembro de 2026",
};

const SECTIONS: { title: string; items: string[] }[] = [
  {
    title: "Quem é responsável",
    items: [
      `O sistema é fornecido por ${COMPANY.name} (${COMPANY.document}).`,
      "Cada barbearia decide o que fazer com os dados dos próprios clientes (é a controladora deles). Nós guardamos e processamos esses dados para ela (somos operadores). Dos dados de quem cria conta no painel, nós somos os controladores.",
    ],
  },
  {
    title: "Que dados guardamos",
    items: [
      "Da barbearia e da equipe: nome, e-mail, senha (guardada cifrada), WhatsApp, endereço, serviços, horários e lançamentos financeiros. A logo e as fotos da equipe, quando enviadas, aparecem na página pública da barbearia.",
      "De quem agenda: nome, telefone, histórico de atendimentos, valores, avaliações e anotações que a equipe fizer (por exemplo, preferências de corte).",
      "De quem preenche o cadastro ou a lista de espera: nome, telefone e quem indicou.",
      "Quando a barbearia usa o assistente de WhatsApp: as mensagens trocadas com o número dela.",
    ],
  },
  {
    title: "Para que usamos",
    items: ["Marcar, confirmar e lembrar horários, atender o cliente e mostrar à barbearia os números do próprio negócio. Não vendemos dados."],
  },
  {
    title: "Com quem os dados passam",
    items: [
      "Supabase (banco de dados, imagens e login) e Vercel (hospedagem do site).",
      "Quando o assistente de WhatsApp está ligado: o servidor de mensagens (Evolution API) e o provedor de inteligência artificial (Groq ou, pelo AI Gateway da Vercel, outro provedor), que recebe o texto da conversa para escrever a resposta.",
      "Cloudflare Turnstile, quando ativado, para barrar robôs.",
      "Pixel da Meta, somente nas páginas de barbearias que o configurarem.",
      "WhatsApp, quando alguém toca em um botão que abre a conversa.",
      "Esses serviços podem processar dados fora do Brasil.",
    ],
  },
  {
    title: "Cookies",
    items: ["Usamos cookies para manter o login no painel e guardar preferências no aparelho. O pixel da Meta, quando usado pela barbearia, define cookies próprios."],
  },
  {
    title: "Por quanto tempo",
    items: ["Enquanto a conta da barbearia existir. Ao excluir a conta, os dados são apagados; cópias de segurança dos fornecedores expiram no prazo deles."],
  },
  {
    title: "Seus direitos",
    items: [
      "Você pode pedir acesso, correção ou exclusão dos seus dados (Lei 13.709/2018, LGPD).",
      "Clientes: peça à barbearia onde você agendou, ou escreva para o contato abaixo.",
      "Barbearias e equipe: no painel, em Mais → Minha conta → Excluir conta. Também atendemos o pedido pelo contato abaixo.",
    ],
  },
  { title: "Contato", items: [COMPANY.contact] },
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 px-5 pb-16 pt-[calc(2rem+env(safe-area-inset-top))]">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Política de privacidade</h1>
        <p className="text-sm text-muted-foreground">Atualizada em {COMPANY.updatedAt}.</p>
      </div>
      {SECTIONS.map((section) => (
        <section key={section.title} className="space-y-2">
          <h2 className="font-semibold">{section.title}</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
            {section.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
      <Link href="/" className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-2">
        Voltar ao início
      </Link>
    </main>
  );
}
