import { DragDropContext, type OnDragEndResponder } from "@hello-pangea/dnd";
import { useDataProvider, useListContext, useNotify, useStore } from "ra-core";
import { useEffect, useState } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

import {
  ABAS_DO_FUNIL,
  COLUNAS_DO_FUNIL,
  colunaDaEtapa,
  etapaAoSoltar,
} from "../agente/etapas";
import type { Deal } from "../types";
import { DealColumn } from "./DealColumn";

type DealsPorColuna = Record<string, Deal[]>;

// O funil agrupa as etapas do agente: os lembretes ficam na coluna do assunto, marcados no card.
const agrupar = (deals: Deal[]) => {
  const colunas: DealsPorColuna = Object.fromEntries(
    COLUNAS_DO_FUNIL.map((c) => [c.value, [] as Deal[]]),
  );
  deals.forEach((d) => colunas[colunaDaEtapa(d.stage)].push(d));
  return colunas;
};

export const DealListContent = () => {
  const { data, isPending, refetch } = useListContext<Deal>();
  const dataProvider = useDataProvider();
  const notify = useNotify();
  const [colunas, setColunas] = useState<DealsPorColuna>(() => agrupar([]));
  const [aba, setAba] = useStore<string>("funil.aba", "vendas");
  const abaAtual =
    ABAS_DO_FUNIL.find((a) => a.value === aba) ?? ABAS_DO_FUNIL[0];
  // "Em produção" conta só na aba Clientes
  const naAba = (a: (typeof ABAS_DO_FUNIL)[number]) =>
    a.colunas
      .filter((c) => c !== "fechou" || a.value === "clientes")
      .reduce((n, c) => n + (colunas[c]?.length ?? 0), 0);

  useEffect(() => {
    if (data) setColunas(agrupar(data));
  }, [data]);

  if (isPending) return null;

  const onDragEnd: OnDragEndResponder = ({ source, destination }) => {
    // shortcut: a ordem dentro da coluna não é salva; o card só muda de situação ao trocar de coluna.
    if (!destination || destination.droppableId === source.droppableId) return;
    const deal = colunas[source.droppableId][source.index];
    const stage = etapaAoSoltar(destination.droppableId, deal.stage);
    const destino = [...colunas[destination.droppableId]];
    destino.splice(destination.index, 0, { ...deal, stage });
    setColunas({
      ...colunas,
      [source.droppableId]: colunas[source.droppableId].filter(
        (_, i) => i !== source.index,
      ),
      [destination.droppableId]: destino,
    });
    dataProvider
      .update("deals", { id: deal.id, data: { stage }, previousData: deal })
      .then(() => notify("Situação mudada. O agente recebe em até 1 minuto."))
      .catch(() =>
        notify("Não consegui mudar a situação. Tente de novo.", {
          type: "error",
        }),
      )
      .finally(() => refetch());
  };

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <Tabs value={abaAtual.value} onValueChange={(v) => setAba(String(v))}>
        <TabsList className="mb-3">
          {ABAS_DO_FUNIL.map((a) => (
            <TabsTrigger key={a.value} value={a.value} className="gap-1.5">
              {a.label}
              <span className="text-xs tabular-nums text-muted-foreground">
                {naAba(a)}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <div className="flex gap-3 overflow-x-auto pb-4">
        {COLUNAS_DO_FUNIL.filter((c) =>
          (abaAtual.colunas as readonly string[]).includes(c.value),
        ).map((c) => (
          <DealColumn
            key={c.value}
            coluna={c.value}
            label={c.label}
            deals={colunas[c.value]}
          />
        ))}
      </div>
    </DragDropContext>
  );
};
