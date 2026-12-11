import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

// Etapas do lead. A conversão para a situação que o agente entende fica no banco (agente.s_da_etapa).
export const ETAPAS = [
  { value: "fila", label: "Na fila", grupo: "Prospecção" },
  { value: "enviada", label: "1ª mensagem enviada", grupo: "Prospecção" },
  { value: "lembrete", label: "2ª mensagem enviada", grupo: "Prospecção" },
  { value: "respondeu", label: "Aguardando resposta", grupo: "Conversa" },
  {
    value: "conversa-sem-resposta",
    label: "Parou de responder",
    grupo: "Conversa",
  },
  { value: "analisando", label: "Analisando", grupo: "Conversa" },
  {
    value: "analisando-lembrete-1",
    label: "1º lembrete da análise",
    grupo: "Conversa",
  },
  {
    value: "analisando-lembrete-2",
    label: "2º lembrete da análise",
    grupo: "Conversa",
  },
  {
    value: "analisando-sem-resposta",
    label: "Estava analisando e não respondeu",
    grupo: "Conversa",
  },
  { value: "pediu-demo", label: "Pediu a demonstração", grupo: "Conversa" },
  { value: "demo-enviada", label: "Demonstração enviada", grupo: "Conversa" },
  {
    value: "demo-lembrete-1",
    label: "1º lembrete da demonstração",
    grupo: "Conversa",
  },
  {
    value: "demo-lembrete-2",
    label: "2º lembrete da demonstração",
    grupo: "Conversa",
  },
  {
    value: "demo-sem-resposta",
    label: "Recebeu a demonstração e não respondeu",
    grupo: "Conversa",
  },
  { value: "proposta-enviada", label: "Proposta enviada", grupo: "Conversa" },
  {
    value: "proposta-lembrete-1",
    label: "1º lembrete da proposta",
    grupo: "Conversa",
  },
  {
    value: "proposta-lembrete-2",
    label: "2º lembrete da proposta",
    grupo: "Conversa",
  },
  {
    value: "proposta-sem-resposta",
    label: "Recebeu a proposta e não respondeu",
    grupo: "Conversa",
  },
  { value: "negociando", label: "Negociando", grupo: "Conversa" },
  { value: "vai-fechar", label: "Vai fechar em data", grupo: "Conversa" },
  { value: "interesse-futuro", label: "Interesse futuro", grupo: "Conversa" },
  { value: "fechou", label: "Em produção", grupo: "Clientes" },
  {
    value: "esperando-aprovacao",
    label: "Esperando aprovação",
    grupo: "Clientes",
  },
  { value: "entregue", label: "Entregue", grupo: "Clientes" },
  { value: "sem-interesse", label: "Sem interesse", grupo: "Encerrados" },
  {
    value: "sem-whatsapp",
    label: "Sem WhatsApp ou número errado",
    grupo: "Encerrados",
  },
] as const;

export const GRUPOS = [
  "Prospecção",
  "Conversa",
  "Clientes",
  "Encerrados",
] as const;

// Igual a APROVADO no agente.py: com false, o agente guarda a data e avisa você, mas não escreve sozinho.
// Textos aprovados pelo Ton em 10/12/2026.
export const RETOMADA_LIBERADA: Record<string, boolean> = {
  "vai-fechar": true,
  "interesse-futuro": true,
};
export const ETAPAS_COM_DATA = ["vai-fechar", "interesse-futuro"];

const PARA_SE_ESCREVER =
  " Se o lead escrever, o agente não cobra e avisa você.";

// O que o agente faz em cada etapa, para mostrar embaixo do seletor.
export const ACAO_DO_AGENTE: Record<string, string> = {
  fila: "O agente manda a 1ª mensagem no próximo lote.",
  enviada: "O agente lê a resposta e responde quando a regra deixa.",
  lembrete: "O agente lê a resposta e responde quando a regra deixa.",
  respondeu:
    "Resposta de pessoa que o agente não soube classificar: ele não responde, avisa você. Se o lead recusar, ele agradece sozinho.",
  "conversa-sem-resposta":
    "A conversa parou. O agente não escreve; se o lead voltar a escrever, ele avisa você.",
  negociando:
    "Você está negociando: o agente não escreve nem cobra. Quando fechar, mude para Vai fechar ou Em produção.",
  analisando:
    "O agente não responde: avisa você quando o lead escrever. Com data escolhida, ele manda o lembrete.",
  "pediu-demo":
    "Quando você mandar o link da demonstração na conversa, o agente muda para Demonstração enviada e começa os lembretes.",
  "vai-fechar":
    "No dia marcado, a partir das 9h, o agente chama para fechar e passa para Proposta enviada. Se o lead escrever antes, ele avisa você.",
  "interesse-futuro":
    "No dia marcado, a partir das 9h, o agente oferece de novo a demonstração. Se o lead escrever antes, ele avisa você.",
  fechou:
    "Cliente: o agente não escreve. Serviço, mensalidade e acompanhamento ficam na página do cliente.",
  "esperando-aprovacao":
    "Site pronto, esperando o cliente aprovar. O agente não escreve.",
  entregue: "Serviço entregue. O agente não escreve.",
  "analisando-lembrete-1":
    "1º lembrete enviado. Na data do 2º, sem resposta, o agente manda o 2º." +
    PARA_SE_ESCREVER,
  "analisando-lembrete-2":
    "2º lembrete enviado. Sem resposta até as 13h do próximo dia útil, o agente para de cobrar e muda a situação." +
    PARA_SE_ESCREVER,
  "demo-enviada":
    "Sem resposta até a data do 1º lembrete, o agente manda o lembrete." +
    PARA_SE_ESCREVER,
  "demo-lembrete-1":
    "1º lembrete enviado. Sem resposta até a data do 2º, o agente manda o 2º." +
    PARA_SE_ESCREVER,
  "demo-lembrete-2":
    "2º lembrete enviado. Sem resposta até as 13h do próximo dia útil, o agente para de cobrar e muda a situação." +
    PARA_SE_ESCREVER,
  "proposta-enviada":
    "Sem resposta até a data do 1º lembrete, o agente manda o lembrete." +
    PARA_SE_ESCREVER,
  "proposta-lembrete-1":
    "1º lembrete enviado. Sem resposta até a data do 2º, o agente manda o 2º." +
    PARA_SE_ESCREVER,
  "proposta-lembrete-2":
    "2º lembrete enviado. Sem resposta até as 13h do próximo dia útil, o agente para de cobrar e muda a situação." +
    PARA_SE_ESCREVER,
  "sem-interesse": "O agente não escreve mais para este lead.",
  "sem-whatsapp": "O agente ignora este lead.",
};

// Cada coluna do funil é também uma lista no WhatsApp (o agente mantém as duas iguais).
export const LISTA_NO_WHATSAPP: Record<string, string> = {
  respondeu: "Aguardando resposta",
  analisando: "Analisando",
  "pediu-demo": "Interessado",
  "demo-enviada": "Demo enviada",
  "proposta-enviada": "Proposta enviada",
  negociando: "Negociando",
  "nao-respondeu": "Não respondeu",
  "vai-fechar": "Vai fechar",
  "interesse-futuro": "Interesse futuro",
  fechou: "Fechado",
  "esperando-aprovacao": "Esperando aprovação",
  entregue: "Entregue",
};
// Onde cada etapa aparece no funil, da esquerda (longe de fechar) para a direita (perto de fechar).
// Os lembretes ficam na coluna do assunto, marcados no card.
export const COLUNAS_DO_FUNIL = [
  {
    value: "nao-respondeu",
    label: "Não respondeu",
    etapas: [
      "conversa-sem-resposta",
      "analisando-sem-resposta",
      "demo-sem-resposta",
      "proposta-sem-resposta",
    ],
  },
  {
    value: "interesse-futuro",
    label: "Interesse futuro",
    etapas: ["interesse-futuro"],
  },
  {
    value: "respondeu",
    label: "Aguardando resposta",
    etapas: ["respondeu"],
  },
  {
    value: "analisando",
    label: "Analisando",
    etapas: ["analisando", "analisando-lembrete-1", "analisando-lembrete-2"],
  },
  {
    value: "pediu-demo",
    label: "Pediu a demonstração",
    etapas: ["pediu-demo"],
  },
  {
    value: "demo-enviada",
    label: "Demonstração enviada",
    etapas: ["demo-enviada", "demo-lembrete-1", "demo-lembrete-2"],
  },
  {
    value: "proposta-enviada",
    label: "Proposta enviada",
    etapas: ["proposta-enviada", "proposta-lembrete-1", "proposta-lembrete-2"],
  },
  { value: "negociando", label: "Negociando", etapas: ["negociando"] },
  { value: "vai-fechar", label: "Vai fechar", etapas: ["vai-fechar"] },
  { value: "fechou", label: "Em produção", etapas: ["fechou"] },
  {
    value: "esperando-aprovacao",
    label: "Esperando aprovação",
    etapas: ["esperando-aprovacao"],
  },
  { value: "entregue", label: "Entregue", etapas: ["entregue"] },
] as const;

// Abas do funil. "Em produção" aparece nas duas: é para onde o card vai quando fecha.
export const ABAS_DO_FUNIL = [
  {
    value: "vendas",
    label: "Vendas",
    colunas: [
      "nao-respondeu",
      "interesse-futuro",
      "respondeu",
      "analisando",
      "pediu-demo",
      "demo-enviada",
      "proposta-enviada",
      "negociando",
      "vai-fechar",
      "fechou",
    ],
  },
  {
    value: "clientes",
    label: "Clientes",
    colunas: ["fechou", "esperando-aprovacao", "entregue"],
  },
] as const;

export const colunaDaEtapa = (etapa?: string | null) =>
  COLUNAS_DO_FUNIL.find((c) =>
    (c.etapas as readonly string[]).includes(etapa ?? ""),
  )?.value ?? "respondeu";

// Etapa ao soltar o card numa coluna. "Não respondeu" segue o assunto de onde o card veio.
export const etapaAoSoltar = (coluna: string, etapaAtual: string) => {
  if (coluna !== "nao-respondeu") return coluna;
  if (etapaAtual.startsWith("analisando")) return "analisando-sem-resposta";
  if (etapaAtual === "respondeu" || etapaAtual === "interesse-futuro")
    return "conversa-sem-resposta";
  return etapaAtual.includes("demo")
    ? "demo-sem-resposta"
    : "proposta-sem-resposta";
};

// Etapas em que o 1º e o 2º lembrete podem ter data escolhida.
export const ANTES_DO_1O = ["demo-enviada", "proposta-enviada", "analisando"];
export const ANTES_DO_2O = [
  ...ANTES_DO_1O,
  "demo-lembrete-1",
  "proposta-lembrete-1",
  "analisando-lembrete-1",
];

// "qui 11/12 13:00"
export const diaEHora = (iso?: string | null) =>
  iso ? format(new Date(iso), "EEE dd/MM HH:mm", { locale: ptBR }) : "";

// O que o card do funil mostra embaixo do nome: o próximo passo do agente ou onde o lead parou.
export const proximoPasso = (
  etapa: string,
  c: {
    lembrete1_em?: string | null;
    lembrete2_em?: string | null;
    retomar_em?: string | null;
  },
): { texto: string; atrasado?: boolean } | null => {
  if (ETAPAS_COM_DATA.includes(etapa))
    return c.retomar_em
      ? {
          texto: `${etapa === "vai-fechar" ? "Fecha" : "Voltar a falar"} em ${dataCurta(c.retomar_em)}`,
          atrasado: c.retomar_em < hojeNaBahia(),
        }
      : { texto: "Sem data marcada", atrasado: true };
  if (etapa.endsWith("-sem-resposta")) return { texto: rotuloEtapa(etapa) };
  if (etapa.endsWith("-lembrete-2")) return { texto: "2º lembrete enviado" };
  if (etapa.endsWith("-lembrete-1"))
    return {
      texto: c.lembrete2_em
        ? `1º enviado · 2º ${diaEHora(c.lembrete2_em)}`
        : "1º lembrete enviado",
    };
  if (ANTES_DO_1O.includes(etapa))
    return c.lembrete1_em
      ? { texto: `1º lembrete ${diaEHora(c.lembrete1_em)}` }
      : etapa === "analisando"
        ? { texto: "Sem lembrete marcado" }
        : { texto: "1º lembrete no dia útil seguinte" };
  return null;
};

// Igual a LEMBRETE_ANALISANDO_APROVADO no agente.py (textos aprovados em 10/12/2026): os dois mudam juntos.
export const LEMBRETE_ANALISANDO_LIBERADO = true;

export const SILENCIO = "O agente fica em silêncio: a conversa é sua.";

export const rotuloEtapa = (value?: string | null) =>
  ETAPAS.find((e) => e.value === value)?.label ?? "Sem situação";

export const hojeNaBahia = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "America/Bahia" });

export const dataCurta = (iso?: string | null) =>
  iso
    ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR")
    : "";
