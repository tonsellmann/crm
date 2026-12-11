import { useNavigate } from "react-router";

// Volta para a tela de onde a pessoa veio (o Hoje, o funil, a busca). Quem abriu o link direto,
// sem tela anterior no CRM, vai para `destino`.
export const useVoltar = (destino: string) => {
  const navigate = useNavigate();
  return () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx;
    if (idx && idx > 0) navigate(-1);
    else navigate(destino);
  };
};

// Telas de lista do menu: nelas não há para onde voltar.
const LISTAS = ["/", "/contacts", "/companies", "/deals"];

export const destinoDoVoltar = (caminho: string): string | null => {
  if (LISTAS.includes(caminho) || caminho.startsWith("/deals/")) return null; // negócio abre em janela, que já tem fechar
  const raiz = "/" + caminho.split("/")[1];
  return LISTAS.includes(raiz) ? raiz : "/";
};
