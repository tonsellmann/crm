import { ArrowLeft } from "lucide-react";
import { useLocation } from "react-router";
import { Button } from "@/components/ui/button";

import { destinoDoVoltar, useVoltar } from "../misc/voltar";

// Botão de voltar das telas de detalhe no computador (empresa, cliente, edição, configurações).
export const BotaoVoltar = () => {
  const { pathname } = useLocation();
  const destino = destinoDoVoltar(pathname);
  const voltar = useVoltar(destino ?? "/");
  if (!destino) return null;
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={voltar}
      className="-ml-2 mb-2 text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft />
      Voltar
    </Button>
  );
};
