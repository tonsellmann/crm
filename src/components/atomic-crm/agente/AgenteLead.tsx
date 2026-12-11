import { useGetList, useNotify, useRefresh, useUpdate } from "ra-core";
import { format } from "date-fns";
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
import type { Company, Deal } from "../types";
import { Contrato } from "../clientes/SecaoContrato";
import {
  ACAO_DO_AGENTE,
  ANTES_DO_1O,
  ANTES_DO_2O,
  ETAPAS,
  ETAPAS_COM_DATA,
  GRUPOS,
  LEMBRETE_ANALISANDO_LIBERADO,
  RETOMADA_LIBERADA,
  SILENCIO,
  dataCurta,
  rotuloEtapa,
} from "./etapas";

// O campo datetime-local trabalha na hora do navegador; o banco guarda em UTC.
const paraCampo = (iso?: string | null) =>
  iso ? format(new Date(iso), "yyyy-MM-dd'T'HH:mm") : "";
const doCampo = (valor: string) =>
  valor ? new Date(valor).toISOString() : null;

// Situação, observação e data de retomada do lead. O que muda aqui vai para o agente em até 1 minuto.
export const AgenteLead = ({ record }: { record: Company }) => {
  const [update, { isPending }] = useUpdate();
  const notify = useNotify();
  const refresh = useRefresh();
  const [obs, setObs] = useState(record.obs ?? "");
  const [retomar, setRetomar] = useState(record.retomar_em ?? "");
  useEffect(() => setObs(record.obs ?? ""), [record.obs]);
  useEffect(() => setRetomar(record.retomar_em ?? ""), [record.retomar_em]);
  const [lembrete1, setLembrete1] = useState(paraCampo(record.lembrete1_em));
  const [lembrete2, setLembrete2] = useState(paraCampo(record.lembrete2_em));
  useEffect(
    () => setLembrete1(paraCampo(record.lembrete1_em)),
    [record.lembrete1_em],
  );
  useEffect(
    () => setLembrete2(paraCampo(record.lembrete2_em)),
    [record.lembrete2_em],
  );
  if (!record.lead_id) return null;
  const etapa = record.etapa ?? "";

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
    <>
      <AsideSection title="Agente de prospecção">
        <div className="@container">
          <div className="grid gap-x-6 gap-y-4 @xl:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label
                className="text-xs text-muted-foreground"
                htmlFor="agente-etapa"
              >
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
                  <SelectValue>
                    {(v: string | null) => rotuloEtapa(v)}
                  </SelectValue>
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

              {etapa && ANTES_DO_2O.includes(etapa) ? (
                <div className="mt-3 flex flex-col gap-2 rounded-md border p-3">
                  {ANTES_DO_1O.includes(etapa) ? (
                    <div className="flex flex-col gap-1">
                      <label
                        className="text-xs text-muted-foreground"
                        htmlFor="agente-lembrete1"
                      >
                        1º lembrete em
                      </label>
                      <Input
                        id="agente-lembrete1"
                        type="datetime-local"
                        value={lembrete1}
                        disabled={isPending}
                        onChange={(e) => setLembrete1(e.target.value)}
                        onBlur={() => {
                          if (lembrete1 !== paraCampo(record.lembrete1_em))
                            salvar({ lembrete1_em: doCampo(lembrete1) });
                        }}
                      />
                    </div>
                  ) : null}
                  <div className="flex flex-col gap-1">
                    <label
                      className="text-xs text-muted-foreground"
                      htmlFor="agente-lembrete2"
                    >
                      2º lembrete em
                    </label>
                    <Input
                      id="agente-lembrete2"
                      type="datetime-local"
                      value={lembrete2}
                      disabled={isPending}
                      onChange={(e) => setLembrete2(e.target.value)}
                      onBlur={() => {
                        if (lembrete2 !== paraCampo(record.lembrete2_em))
                          salvar({ lembrete2_em: doCampo(lembrete2) });
                      }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {ANTES_DO_1O.includes(etapa) && !record.lembrete1_em
                      ? etapa === "analisando"
                        ? "Sem data, o agente não manda lembrete. "
                        : "Sem data, o 1º sai às 13h do dia útil seguinte à mudança de situação. "
                      : ""}
                    O 2º vem sozinho para o dia útil seguinte ao 1º. O agente
                    envia de segunda a sábado até as 18h; sem resposta, a
                    situação muda no dia útil seguinte ao 2º.
                  </p>
                  {etapa.startsWith("analisando") &&
                  !LEMBRETE_ANALISANDO_LIBERADO ? (
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      Os textos do lembrete da análise ainda esperam sua
                      aprovação: até lá, o agente guarda as datas e não envia.
                    </p>
                  ) : null}
                </div>
              ) : null}

              <label
                className="text-xs text-muted-foreground mt-3"
                htmlFor="agente-retomar"
              >
                {etapa === "vai-fechar"
                  ? "Vai fechar em"
                  : etapa === "interesse-futuro"
                    ? "Voltar a falar em"
                    : "Lembrar você em"}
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
              {ETAPAS_COM_DATA.includes(etapa) ? (
                <p
                  className={`text-xs ${record.retomar_em && RETOMADA_LIBERADA[etapa] ? "text-muted-foreground" : "text-amber-600 dark:text-amber-400"}`}
                >
                  {!record.retomar_em
                    ? "Escolha a data: sem ela, o agente não sabe quando chamar."
                    : RETOMADA_LIBERADA[etapa]
                      ? "Nesse dia o agente escreve a partir das 9h."
                      : "O texto da mensagem ainda espera sua aprovação: até lá, o agente só lembra você às 8h desse dia."}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Nesse dia, às 8h, o agente lembra você no WhatsApp.
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1">
              <label
                className="text-xs text-muted-foreground"
                htmlFor="agente-obs"
              >
                Observação
              </label>
              <Textarea
                id="agente-obs"
                rows={7}
                value={obs}
                disabled={isPending}
                onChange={(e) => setObs(e.target.value)}
                onBlur={() => {
                  if (obs !== (record.obs ?? "")) salvar({ obs: obs || null });
                }}
              />

              <div className="text-xs text-muted-foreground mt-2 flex flex-col gap-0.5">
                {record.primeiro_contato ? (
                  <span>
                    1ª mensagem em {dataCurta(record.primeiro_contato)}
                  </span>
                ) : null}
                {record.segundo_contato ? (
                  <span>
                    2ª mensagem em {dataCurta(record.segundo_contato)}
                  </span>
                ) : null}
                {record.enviar_agente ? <span>Enviando ao agente…</span> : null}
              </div>
            </div>
          </div>
        </div>
      </AsideSection>
      {record.contrato_em || !ANTES_DA_CONVERSA.includes(etapa) ? (
        <ContratoDoLead record={record} />
      ) : null}
    </>
  );
};

// Lead que ainda não conversou não precisa do formulário do contrato.
const ANTES_DA_CONVERSA = [
  "",
  "fila",
  "enviada",
  "lembrete",
  "sem-interesse",
  "sem-whatsapp",
];

const ContratoDoLead = ({ record }: { record: Company }) => {
  const { data: negocios = [] } = useGetList<Deal>("deals", {
    filter: { company_id: record.id },
    pagination: { page: 1, perPage: 10 },
  });
  return (
    <AsideSection title="Contrato">
      <Contrato
        dono={record}
        negocio={[
          ["Empresa", record.name],
          [
            "Cidade",
            [record.city, record.state_abbr].filter(Boolean).join(" - "),
          ],
          ["Telefone", record.phone_number],
          ["Situação no funil", rotuloEtapa(record.etapa ?? "")],
          ...negocios.map((d): [string, string] => [
            "Negócio",
            d.amount
              ? `${d.name}: R$ ${d.amount.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`
              : d.name,
          ]),
          ["Anotações", record.obs],
        ]}
      />
    </AsideSection>
  );
};
