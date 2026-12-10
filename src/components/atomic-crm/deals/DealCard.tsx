import { Draggable } from "@hello-pangea/dnd";
import { useRecordContext, useRedirect, RecordContextProvider } from "ra-core";
import { ReferenceField } from "@/components/admin/reference-field";
import { NumberField } from "@/components/admin/number-field";
import { Card, CardContent } from "@/components/ui/card";

import { CompanyAvatar } from "../companies/CompanyAvatar";
import { useConfigurationContext } from "../root/ConfigurationContext";
import { proximoPasso } from "../agente/etapas";
import type { Company, Deal } from "../types";
import { formatDealCategories } from "./dealUtils";

export const DealCard = ({ deal, index }: { deal: Deal; index: number }) => {
  if (!deal) return null;

  return (
    <Draggable draggableId={String(deal.id)} index={index}>
      {(provided, snapshot) => (
        <DealCardContent provided={provided} snapshot={snapshot} deal={deal} />
      )}
    </Draggable>
  );
};

export const DealCardContent = ({
  provided,
  snapshot,
  deal,
}: {
  provided?: any;
  snapshot?: any;
  deal: Deal;
}) => {
  const { dealCategories, currency } = useConfigurationContext();
  const redirect = useRedirect();
  const handleClick = () => {
    redirect(`/deals/${deal.id}/show`, undefined, undefined, undefined, {
      _scrollToTop: false,
    });
  };

  return (
    <div
      className="cursor-pointer"
      {...provided?.draggableProps}
      {...provided?.dragHandleProps}
      ref={provided?.innerRef}
      onClick={handleClick}
    >
      <RecordContextProvider value={deal}>
        <Card
          className={`py-3 transition-all duration-200 ${
            snapshot?.isDragging
              ? "opacity-90 transform rotate-1 shadow-lg"
              : "shadow-sm hover:shadow-md"
          }`}
        >
          <CardContent className="px-3 flex flex-col gap-1.5">
            <div className="flex gap-2 items-start">
              <p className="flex-1 text-sm font-medium leading-snug">
                <ReferenceField
                  source="company_id"
                  reference="companies"
                  link={false}
                />
                {/* card do agente: o nome do negócio é o da empresa, não repete */}
                {!deal.do_agente && deal.company_id != null && " - "}
                {!deal.do_agente && deal.name}
              </p>
              <ReferenceField
                source="company_id"
                reference="companies"
                link={false}
              >
                <CompanyAvatar width={20} height={20} />
              </ReferenceField>
            </div>
            {deal.do_agente ? (
              <ReferenceField
                source="company_id"
                reference="companies"
                link={false}
              >
                <ProximoPasso etapa={deal.stage} />
              </ReferenceField>
            ) : null}
            {deal.amount > 0 || deal.categories?.length ? (
              <p className="text-xs text-muted-foreground tabular-nums">
                <NumberField
                  source="amount"
                  options={{
                    style: "currency",
                    currency,
                    currencyDisplay: "narrowSymbol",
                    maximumFractionDigits: 0,
                  }}
                />
                {deal.amount > 0 && deal.categories?.length ? ", " : ""}
                {formatDealCategories(dealCategories, deal.categories)}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </RecordContextProvider>
    </div>
  );
};

// Próximo passo do agente ou onde o lead parou, lido da empresa.
const ProximoPasso = ({ etapa }: { etapa: string }) => {
  const company = useRecordContext<Company>();
  const passo = company ? proximoPasso(etapa, company) : null;
  if (!passo) return null;
  return (
    <p
      className={`text-xs tabular-nums ${
        passo.atrasado ? "text-destructive" : "text-muted-foreground"
      }`}
    >
      {passo.texto}
    </p>
  );
};
