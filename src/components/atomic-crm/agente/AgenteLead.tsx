import { useGetList, useNotify, useRefresh, useUpdate } from "ra-core";
import { format } from "date-fns";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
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
import type { ArquivoDaMensagem, Company, Deal } from "../types";
import { getSupabaseClient } from "../providers/supabase/supabase";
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
                      <TextoDoLembrete
                        n={1}
                        record={record}
                        salvar={salvar}
                        disabled={isPending}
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
                    <TextoDoLembrete
                      n={2}
                      record={record}
                      salvar={salvar}
                      disabled={isPending}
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
      <MensagemProgramada record={record} salvar={salvar} />
      {record.contrato_em || !ANTES_DA_CONVERSA.includes(etapa) ? (
        <ContratoDoLead record={record} />
      ) : null}
    </>
  );
};

type Salvar = (data: Partial<Company>) => void;

// O texto padrão vem do agente (ele sabe se trata por você ou vocês); o editado vale só nesta situação.
const TextoDoLembrete = ({
  n,
  record,
  salvar,
  disabled,
}: {
  n: 1 | 2;
  record: Company;
  salvar: Salvar;
  disabled: boolean;
}) => {
  const campo = n === 1 ? "lembrete1_texto" : "lembrete2_texto";
  const editado = record[campo] ?? null;
  const padrao =
    (n === 1 ? record.lembrete1_padrao : record.lembrete2_padrao) ?? "";
  const [texto, setTexto] = useState(editado ?? padrao);
  useEffect(() => setTexto(editado ?? padrao), [editado, padrao]);
  return (
    <div className="mt-1 flex flex-col gap-1">
      <label
        className="text-xs text-muted-foreground"
        htmlFor={`agente-texto${n}`}
      >
        Mensagem do {n}º lembrete{editado ? " (editada por você)" : ""}
      </label>
      <Textarea
        id={`agente-texto${n}`}
        rows={4}
        value={texto}
        placeholder="O texto padrão chega do agente em até 2 minutos. Se escrever aqui, vale o seu."
        disabled={disabled}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={() => {
          const novo =
            texto.trim() && texto.trim() !== padrao.trim()
              ? texto.trim()
              : null;
          if (novo !== editado) salvar({ [campo]: novo });
        }}
      />
      {editado && padrao ? (
        <button
          type="button"
          className="self-start text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
          disabled={disabled}
          onClick={() => salvar({ [campo]: null })}
        >
          Voltar ao texto padrão
        </button>
      ) : null}
    </div>
  );
};

const quandoCurto = (iso: string) => format(new Date(iso), "dd/MM 'às' HH:mm");

// nome do arquivo na pasta: sem acento nem espaço (o WhatsApp mostra o nome original, que vai à parte)
const nomeSeguro = (nome: string) =>
  nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w.-]+/g, "-");

// Mensagem que o agente envia no dia e hora escolhidos, em qualquer situação do lead.
const MensagemProgramada = ({
  record,
  salvar,
}: {
  record: Company;
  salvar: Salvar;
}) => {
  const notify = useNotify();
  const [quando, setQuando] = useState(paraCampo(record.agendada_em));
  const [texto, setTexto] = useState(record.agendada_texto ?? "");
  const [arquivos, setArquivos] = useState<ArquivoDaMensagem[]>(
    record.agendada_arquivos ?? [],
  );
  const [novos, setNovos] = useState<File[]>([]);
  const [subindo, setSubindo] = useState(false);
  // o CRM se atualiza sozinho: só volta ao que está salvo quando o salvo muda de fato
  const salvo = JSON.stringify([
    record.agendada_em,
    record.agendada_texto,
    record.agendada_arquivos,
  ]);
  useEffect(() => {
    setQuando(paraCampo(record.agendada_em));
    setTexto(record.agendada_texto ?? "");
    setArquivos(record.agendada_arquivos ?? []);
    setNovos([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [salvo]);

  const subir = async (file: File): Promise<ArquivoDaMensagem> => {
    const sb = getSupabaseClient();
    const caminho = `${record.id}/${Date.now()}-${nomeSeguro(file.name)}`;
    const { error } = await sb.storage
      .from("mensagens")
      .upload(caminho, file, { contentType: file.type || undefined });
    if (error) throw error;
    const { data, error: erro } = await sb.storage
      .from("mensagens")
      .createSignedUrl(caminho, 365 * 24 * 3600);
    if (erro || !data) throw erro;
    return { nome: file.name, tipo: file.type, caminho, url: data.signedUrl };
  };

  const programar = async () => {
    if (!quando || (!texto.trim() && !arquivos.length && !novos.length)) {
      notify(
        "Escolha o dia e a hora e escreva a mensagem ou anexe um arquivo.",
        { type: "warning" },
      );
      return;
    }
    setSubindo(true);
    try {
      const subidos = await Promise.all(novos.map(subir));
      salvar({
        agendada_em: doCampo(quando),
        agendada_texto: texto.trim() || null,
        agendada_arquivos: [...arquivos, ...subidos],
      });
    } catch {
      notify("Não consegui subir o arquivo. Tente de novo.", {
        type: "error",
      });
    } finally {
      setSubindo(false);
    }
  };

  return (
    <AsideSection title="Mensagem programada">
      <div className="flex max-w-xl flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label
            className="text-xs text-muted-foreground"
            htmlFor="agente-agendada-em"
          >
            Enviar em
          </label>
          <Input
            id="agente-agendada-em"
            type="datetime-local"
            value={quando}
            disabled={subindo}
            onChange={(e) => setQuando(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label
            className="text-xs text-muted-foreground"
            htmlFor="agente-agendada-texto"
          >
            Mensagem
          </label>
          <Textarea
            id="agente-agendada-texto"
            rows={5}
            value={texto}
            disabled={subindo}
            onChange={(e) => setTexto(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label
            className="text-xs text-muted-foreground"
            htmlFor="agente-agendada-arquivos"
          >
            Arquivos (PDF da proposta, vídeo da demonstração, imagem)
          </label>
          <Input
            id="agente-agendada-arquivos"
            type="file"
            multiple
            disabled={subindo}
            onChange={(e) => {
              setNovos([...novos, ...Array.from(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
          {[...arquivos.map((a) => a.nome), ...novos.map((f) => f.name)].map(
            (nome, k) => (
              <div
                key={`${k}-${nome}`}
                className="flex items-center justify-between gap-2 text-sm"
              >
                <span className="truncate">{nome}</span>
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                  disabled={subindo}
                  onClick={() =>
                    k < arquivos.length
                      ? setArquivos(arquivos.filter((_, i) => i !== k))
                      : setNovos(
                          novos.filter((_, i) => i !== k - arquivos.length),
                        )
                  }
                >
                  Tirar
                </button>
              </div>
            ),
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={subindo}
            onClick={programar}
          >
            {subindo
              ? "Subindo os arquivos…"
              : record.agendada_em
                ? "Salvar alterações"
                : "Programar envio"}
          </Button>
          {record.agendada_em ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={subindo}
              onClick={() =>
                salvar({
                  agendada_em: null,
                  agendada_texto: null,
                  agendada_arquivos: null,
                })
              }
            >
              Cancelar envio
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          {record.agendada_em
            ? `Programada para ${quandoCurto(record.agendada_em)}. `
            : ""}
          O agente envia no horário escolhido, em qualquer situação do lead:
          primeiro o texto, depois os arquivos. A situação não muda sozinha.
          {record.agendada_enviada_em
            ? ` Última mensagem programada enviada em ${quandoCurto(record.agendada_enviada_em)}.`
            : ""}
        </p>
      </div>
    </AsideSection>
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
