import { useNotify, useRefresh, useUpdate } from "ra-core";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { AsideSection } from "../misc/AsideSection";
import type { Company } from "../types";
import {
  ACAO_DO_AGENTE,
  ETAPAS,
  GRUPOS,
  SILENCIO,
  dataCurta,
  rotuloEtapa,
} from "./etapas";

// Situação, observação e data de retomada do lead. O que muda aqui vai para o agente em até 1 minuto.
export const AgenteLead = ({ record }: { record: Company }) => {
  const [update, { isPending }] = useUpdate();
  const notify = useNotify();
  const refresh = useRefresh();
  const [obs, setObs] = useState(record.obs ?? "");
  const [retomar, setRetomar] = useState(record.retomar_em ?? "");
  useEffect(() => setObs(record.obs ?? ""), [record.obs]);
  useEffect(() => setRetomar(record.retomar_em ?? ""), [record.retomar_em]);
  if (!record.lead_id) return null;

  const salvar = (data: Partial<Company>) =>
    update(
      "companies",
      { id: record.id, data, previousData: record },
      {
        mutationMode: "pessimistic",
        onSuccess: () => {
          notify("Salvo. O agente recebe em até 1 minuto.");
          refresh(); // o card do funil muda de coluna junto
        },
        onError: () =>
          notify("Não consegui salvar. Tente de novo.", { type: "error" }),
      },
    );

  return (
    <AsideSection title="Agente de prospecção">
      <label className="text-xs text-muted-foreground" htmlFor="agente-etapa">
        Situação
      </label>
      <Select
        value={record.etapa ?? ""}
        onValueChange={(v) => {
          if (typeof v === "string" && v && v !== record.etapa)
            salvar({ etapa: v });
        }}
      >
        <SelectTrigger
          id="agente-etapa"
          className="w-full"
          disabled={isPending}
        >
          <SelectValue>{(v: string | null) => rotuloEtapa(v)}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {GRUPOS.map((grupo) => (
            <SelectGroup key={grupo}>
              <SelectLabel>{grupo}</SelectLabel>
              {ETAPAS.filter((e) => e.grupo === grupo).map((e) => (
                <SelectItem key={e.value} value={e.value}>
                  {e.label}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
      {record.etapa ? (
        <p className="text-xs text-muted-foreground">
          {ACAO_DO_AGENTE[record.etapa] ?? SILENCIO}
        </p>
      ) : null}

      <label
        className="text-xs text-muted-foreground mt-3"
        htmlFor="agente-retomar"
      >
        Retomar em
      </label>
      <Input
        id="agente-retomar"
        type="date"
        value={retomar}
        disabled={isPending}
        onChange={(e) => setRetomar(e.target.value)}
        onBlur={() => {
          if (retomar !== (record.retomar_em ?? ""))
            salvar({ retomar_em: retomar || null });
        }}
      />

      <label
        className="text-xs text-muted-foreground mt-3"
        htmlFor="agente-obs"
      >
        Observação
      </label>
      <Textarea
        id="agente-obs"
        rows={4}
        value={obs}
        disabled={isPending}
        onChange={(e) => setObs(e.target.value)}
        onBlur={() => {
          if (obs !== (record.obs ?? "")) salvar({ obs: obs || null });
        }}
      />

      <div className="text-xs text-muted-foreground mt-2 flex flex-col gap-0.5">
        {record.primeiro_contato ? (
          <span>1ª mensagem em {dataCurta(record.primeiro_contato)}</span>
        ) : null}
        {record.segundo_contato ? (
          <span>2ª mensagem em {dataCurta(record.segundo_contato)}</span>
        ) : null}
        {record.enviar_agente ? <span>Enviando ao agente…</span> : null}
      </div>
    </AsideSection>
  );
};
