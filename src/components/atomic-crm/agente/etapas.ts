// Etapas do lead. A conversão para a situação que o agente entende fica no banco (agente.s_da_etapa).
export const ETAPAS = [
  { value: "fila", label: "Na fila", grupo: "Prospecção" },
  { value: "enviada", label: "1ª mensagem enviada", grupo: "Prospecção" },
  { value: "lembrete", label: "2ª mensagem enviada", grupo: "Prospecção" },
  { value: "respondeu", label: "Respondeu", grupo: "Conversa" },
  { value: "pediu-demo", label: "Pediu a demonstração", grupo: "Conversa" },
  { value: "demo-enviada", label: "Demonstração enviada", grupo: "Conversa" },
  {
    value: "demo-sem-resposta",
    label: "Viu a demonstração e não respondeu",
    grupo: "Conversa",
  },
  { value: "proposta-enviada", label: "Proposta enviada", grupo: "Conversa" },
  {
    value: "proposta-sem-resposta",
    label: "Proposta sem resposta",
    grupo: "Conversa",
  },
  { value: "retomar", label: "Retomar em data", grupo: "Conversa" },
  { value: "fechou", label: "Fechou", grupo: "Encerrados" },
  { value: "sem-interesse", label: "Sem interesse", grupo: "Encerrados" },
  { value: "sem-whatsapp", label: "Sem WhatsApp", grupo: "Encerrados" },
] as const;

export const GRUPOS = ["Prospecção", "Conversa", "Encerrados"] as const;

// O que o agente faz em cada etapa, para mostrar embaixo do seletor.
export const ACAO_DO_AGENTE: Record<string, string> = {
  fila: "O agente manda a 1ª mensagem no próximo lote.",
  enviada: "O agente lê a resposta e responde quando a regra deixa.",
  lembrete: "O agente lê a resposta e responde quando a regra deixa.",
  respondeu: "O agente não responde: avisa você quando o lead escrever.",
  retomar:
    "O agente não responde e avisa você quando o lead escrever. No dia da retomada, lembra você às 8h.",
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
