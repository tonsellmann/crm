// Etapas do lead. A conversão para a situação que o agente entende fica no banco (agente.s_da_etapa).
export const ETAPAS = [
  { value: "fila", label: "Na fila", grupo: "Prospecção" },
  { value: "enviada", label: "1ª mensagem enviada", grupo: "Prospecção" },
  { value: "lembrete", label: "2ª mensagem enviada", grupo: "Prospecção" },
  { value: "respondeu", label: "Respondeu", grupo: "Conversa" },
  { value: "analisando", label: "Analisando", grupo: "Conversa" },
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
  { value: "retomar", label: "Retomar em data", grupo: "Conversa" },
  { value: "fechou", label: "Fechou", grupo: "Encerrados" },
  { value: "sem-interesse", label: "Sem interesse", grupo: "Encerrados" },
  { value: "sem-whatsapp", label: "Sem WhatsApp", grupo: "Encerrados" },
] as const;

export const GRUPOS = ["Prospecção", "Conversa", "Encerrados"] as const;

const PARA_SE_ESCREVER =
  " Se o lead escrever, o agente não cobra e avisa você.";

// O que o agente faz em cada etapa, para mostrar embaixo do seletor.
export const ACAO_DO_AGENTE: Record<string, string> = {
  fila: "O agente manda a 1ª mensagem no próximo lote.",
  enviada: "O agente lê a resposta e responde quando a regra deixa.",
  lembrete: "O agente lê a resposta e responde quando a regra deixa.",
  respondeu: "O agente não responde: avisa você quando o lead escrever.",
  analisando:
    "O lead disse que vai analisar, sem data. O agente não responde: avisa você quando o lead escrever.",
  retomar:
    "O agente não responde e avisa você quando o lead escrever. No dia da retomada, lembra você às 8h.",
  "demo-enviada":
    "Sem resposta até as 13h do próximo dia útil (segunda a sábado), o agente manda o 1º lembrete." +
    PARA_SE_ESCREVER,
  "demo-lembrete-1":
    "1º lembrete enviado. Sem resposta até as 13h do próximo dia útil, o agente manda o 2º." +
    PARA_SE_ESCREVER,
  "demo-lembrete-2":
    "2º lembrete enviado. Sem resposta até as 13h do próximo dia útil, o agente para de cobrar e muda a situação." +
    PARA_SE_ESCREVER,
  "proposta-enviada":
    "Sem resposta até as 13h do próximo dia útil (segunda a sábado), o agente manda o 1º lembrete." +
    PARA_SE_ESCREVER,
  "proposta-lembrete-1":
    "1º lembrete enviado. Sem resposta até as 13h do próximo dia útil, o agente manda o 2º." +
    PARA_SE_ESCREVER,
  "proposta-lembrete-2":
    "2º lembrete enviado. Sem resposta até as 13h do próximo dia útil, o agente para de cobrar e muda a situação." +
    PARA_SE_ESCREVER,
  "sem-interesse": "O agente não escreve mais para este lead.",
  "sem-whatsapp": "O agente ignora este lead.",
};
export const SILENCIO = "O agente fica em silêncio: a conversa é sua.";

export const rotuloEtapa = (value?: string | null) =>
  ETAPAS.find((e) => e.value === value)?.label ?? "Sem situação";

export const hojeNaBahia = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "America/Bahia" });

export const dataCurta = (iso?: string | null) =>
  iso
    ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR")
    : "";
