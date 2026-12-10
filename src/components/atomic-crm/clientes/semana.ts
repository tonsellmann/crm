import { hojeNaBahia } from "../agente/etapas";

// Semanas começam na segunda. Datas em AAAA-MM-DD, ao meio-dia para o fuso não mudar o dia.
export const somaDias = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("sv-SE");
};
export const segundaDa = (iso: string) =>
  somaDias(iso, -((new Date(`${iso}T12:00:00`).getDay() + 6) % 7));
export const semanaAtual = () => segundaDa(hojeNaBahia());
