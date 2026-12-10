import { Droppable } from "@hello-pangea/dnd";

import { useConfigurationContext } from "../root/ConfigurationContext";
import type { Deal } from "../types";
import { DealCard } from "./DealCard";

export const DealColumn = ({
  coluna,
  label,
  deals,
}: {
  coluna: string;
  label: string;
  deals: Deal[];
}) => {
  const { currency } = useConfigurationContext();
  const total = deals.reduce((sum, deal) => sum + (deal.amount ?? 0), 0);
  return (
    <section
      aria-label={label}
      className="flex-1 min-w-40 flex flex-col rounded-xl bg-muted/50 p-2"
    >
      <header className="px-1 pb-2 min-h-12">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold leading-tight">{label}</h3>
          <span className="text-xs text-muted-foreground tabular-nums">
            {deals.length}
          </span>
        </div>
        {total > 0 ? (
          <p className="text-xs text-muted-foreground tabular-nums">
            {total.toLocaleString("pt-BR", {
              style: "currency",
              currency,
              maximumFractionDigits: 0,
            })}
          </p>
        ) : null}
      </header>
      <Droppable droppableId={coluna}>
        {(droppableProvided, snapshot) => (
          <div
            ref={droppableProvided.innerRef}
            {...droppableProvided.droppableProps}
            className={`flex flex-1 flex-col gap-2 rounded-lg min-h-24 transition-colors ${
              snapshot.isDraggingOver ? "bg-muted" : ""
            }`}
          >
            {deals.map((deal, index) => (
              <DealCard key={deal.id} deal={deal} index={index} />
            ))}
            {droppableProvided.placeholder}
            {!deals.length && !snapshot.isDraggingOver ? (
              <p className="px-1 py-2 text-xs text-muted-foreground">
                Nenhum lead
              </p>
            ) : null}
          </div>
        )}
      </Droppable>
    </section>
  );
};
