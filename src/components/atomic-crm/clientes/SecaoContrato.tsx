import { useNotify } from "ra-core";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { dataCurta } from "../agente/etapas";
import { rotuloCampo, textoParaContrato } from "./contrato";

type Dono = {
  contrato_token?: string | null;
  contrato_tipo?: "cpf" | "cnpj" | null;
  dados_contrato?: Record<string, string> | null;
  contrato_em?: string | null;
};

// Link do formulário do contrato e os dados que o cliente mandou. Fica no lead e na página do cliente
// (os dados moram na empresa, pedido do Ton em 10/12/2026).
export const Contrato = ({
  dono,
  negocio,
}: {
  dono: Dono;
  negocio: [string, string | number | null | undefined][];
}) => {
  const notify = useNotify();
  if (!dono.contrato_token) return null;
  const link = `${window.location.origin}${window.location.pathname}#/contrato/${dono.contrato_token}`;
  const dados = dono.dados_contrato ?? {};
  const copiar = (texto: string, aviso: string) =>
    navigator.clipboard
      .writeText(texto)
      .then(() => notify(aviso))
      .catch(() => notify("Não consegui copiar.", { type: "error" }));

  return (
    <div className="flex flex-col gap-3">
      {dono.contrato_em ? (
        <div className="rounded-md border p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm">
              Dados recebidos em {dataCurta(dono.contrato_em)} (
              {dono.contrato_tipo === "cnpj" ? "CNPJ" : "CPF"})
            </p>
            <Button
              size="sm"
              onClick={() =>
                copiar(
                  textoParaContrato(dono.contrato_tipo, dados, negocio),
                  "Tudo copiado. É só colar no pedido do contrato.",
                )
              }
            >
              <Copy /> Copiar tudo para o contrato
            </Button>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {Object.entries(dados)
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{rotuloCampo(k)}</dt>
                  <dd className="break-words">{v}</dd>
                </div>
              ))}
          </dl>
        </div>
      ) : null}
      <p className="text-sm text-muted-foreground">
        {dono.contrato_em
          ? "Se precisar corrigir, mande o mesmo link: o que ele enviar fica no lugar."
          : "Na hora do contrato, mande este link. O cliente escolhe CPF ou CNPJ, preenche, e os dados aparecem aqui com o botão para copiar tudo."}
      </p>
      <div className="flex gap-2">
        <Input
          readOnly
          value={link}
          aria-label="Link do formulário do contrato"
          onFocus={(e) => e.target.select()}
        />
        <Button variant="outline" onClick={() => copiar(link, "Link copiado.")}>
          <Copy /> Copiar link
        </Button>
      </div>
    </div>
  );
};
