import { useEffect, useState } from "react";
import {
  useDataProvider,
  useGetList,
  useNotify,
  useRefresh,
  useUpdate,
} from "ra-core";
import { ChevronLeft, ChevronRight, Copy, ExternalLink, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import type { Acompanhamento, Contact } from "../types";
import { dataCurta } from "../agente/etapas";
import { semanaAtual, somaDias } from "./semana";
import { rotuloCampo } from "./contrato";

const ITENS_SUGERIDOS = [
  "Conteúdo postado no link de aprovação",
  "Agendado na Meta",
];

const Rotulo = ({
  htmlFor,
  children,
}: {
  htmlFor?: string;
  children: string;
}) => (
  <label htmlFor={htmlFor} className="text-xs text-muted-foreground">
    {children}
  </label>
);

const Secao = ({
  titulo,
  children,
  extra,
}: {
  titulo: string;
  children: React.ReactNode;
  extra?: React.ReactNode;
}) => (
  <section className="mt-6 border-t pt-4">
    <div className="mb-3 flex items-center justify-between gap-2">
      <h3 className="font-semibold">{titulo}</h3>
      {extra}
    </div>
    {children}
  </section>
);

// Serviço, mensalidade e acompanhamento semanal do cliente, e o formulário do contrato (pedido do Ton em 10/12/2026).
export const ClienteServico = ({ record }: { record: Contact }) => (
  <>
    <Servico record={record} />
    {record.itens_semana?.length ? <Semana record={record} /> : null}
    <Contrato record={record} />
  </>
);

const Servico = ({ record }: { record: Contact }) => {
  const [update, { isPending }] = useUpdate();
  const notify = useNotify();
  const refresh = useRefresh();
  const inicial = () => ({
    servico: record.servico ?? "",
    valor_mensal: record.valor_mensal?.toString() ?? "",
    vencimento: record.vencimento?.toString() ?? "",
    link_aprovacao: record.link_aprovacao ?? "",
  });
  const [campos, setCampos] = useState(inicial);
  const [novoItem, setNovoItem] = useState("");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setCampos(inicial()), [record]);
  const itens = record.itens_semana ?? [];

  const salvar = (data: Partial<Contact>) =>
    update(
      "contacts",
      { id: record.id, data, previousData: record },
      {
        mutationMode: "pessimistic",
        onSuccess: () => refresh(),
        onError: () =>
          notify("Não consegui salvar. Tente de novo.", { type: "error" }),
      },
    );

  const aoSair = (k: keyof ReturnType<typeof inicial>) => () => {
    const v = campos[k].trim();
    if (v === inicial()[k]) return;
    if (k === "valor_mensal")
      return salvar({ valor_mensal: v ? Number(v.replace(",", ".")) : null });
    if (k === "vencimento") {
      const dia = Number(v);
      if (v && !(dia >= 1 && dia <= 31))
        return notify("O vencimento é um dia de 1 a 31.", { type: "warning" });
      return salvar({ vencimento: v ? dia : null });
    }
    return salvar({ [k]: v || null });
  };

  const mudarItens = (novos: string[]) => salvar({ itens_semana: novos });

  return (
    <Secao titulo="Serviço">
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
        <div className="flex flex-col gap-1">
          <Rotulo htmlFor="cliente-servico">O que fazemos</Rotulo>
          <Input
            id="cliente-servico"
            placeholder="Ex.: conteúdo semanal do Instagram"
            value={campos.servico}
            disabled={isPending}
            onChange={(e) => setCampos({ ...campos, servico: e.target.value })}
            onBlur={aoSair("servico")}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Rotulo htmlFor="cliente-valor">Mensalidade (R$)</Rotulo>
          <Input
            id="cliente-valor"
            inputMode="decimal"
            placeholder="0,00"
            value={campos.valor_mensal}
            disabled={isPending}
            onChange={(e) =>
              setCampos({ ...campos, valor_mensal: e.target.value })
            }
            onBlur={aoSair("valor_mensal")}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Rotulo htmlFor="cliente-vencimento">Vence todo dia</Rotulo>
          <Input
            id="cliente-vencimento"
            inputMode="numeric"
            placeholder="10"
            value={campos.vencimento}
            disabled={isPending}
            onChange={(e) =>
              setCampos({ ...campos, vencimento: e.target.value })
            }
            onBlur={aoSair("vencimento")}
          />
        </div>
      </div>
      <div className="mt-3 flex flex-col gap-1">
        <Rotulo htmlFor="cliente-link">Link de aprovação do cliente</Rotulo>
        <div className="flex gap-2">
          <Input
            id="cliente-link"
            type="url"
            placeholder="https://"
            value={campos.link_aprovacao}
            disabled={isPending}
            onChange={(e) =>
              setCampos({ ...campos, link_aprovacao: e.target.value })
            }
            onBlur={aoSair("link_aprovacao")}
          />
          {record.link_aprovacao ? (
            <a
              href={record.link_aprovacao}
              target="_blank"
              rel="noreferrer"
              aria-label="Abrir o link de aprovação"
              className={buttonVariants({ variant: "outline", size: "icon" })}
            >
              <ExternalLink />
            </a>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <Rotulo>O que conferir toda semana</Rotulo>
        {itens.length ? (
          <ul className="flex flex-wrap gap-2">
            {itens.map((item) => (
              <li
                key={item}
                className="flex items-center gap-1 rounded-md border bg-muted/40 py-1 pl-2 pr-1 text-sm"
              >
                {item}
                <button
                  type="button"
                  aria-label={`Tirar "${item}"`}
                  className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() => mudarItens(itens.filter((i) => i !== item))}
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            Sem itens: o acompanhamento semanal fica escondido.
            <Button
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() => mudarItens(ITENS_SUGERIDOS)}
            >
              Usar: {ITENS_SUGERIDOS.join(" e ")}
            </Button>
          </div>
        )}
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const t = novoItem.trim();
            if (t && !itens.includes(t)) mudarItens([...itens, t]);
            setNovoItem("");
          }}
        >
          <Input
            aria-label="Novo item da semana"
            placeholder="Novo item, ex.: Stories da semana"
            value={novoItem}
            disabled={isPending}
            onChange={(e) => setNovoItem(e.target.value)}
          />
          <Button type="submit" variant="outline" disabled={!novoItem.trim()}>
            Adicionar
          </Button>
        </form>
      </div>
    </Secao>
  );
};

const Semana = ({ record }: { record: Contact }) => {
  const dataProvider = useDataProvider();
  const notify = useNotify();
  const [semana, setSemana] = useState(semanaAtual);
  const [salvando, setSalvando] = useState(false);
  const { data: linhas = [], refetch } = useGetList<Acompanhamento>(
    "acompanhamentos",
    {
      filter: { contact_id: record.id },
      sort: { field: "semana", order: "DESC" },
      pagination: { page: 1, perPage: 52 },
    },
  );
  const linha = linhas.find((l) => l.semana === semana);
  const [link, setLink] = useState("");
  const [notas, setNotas] = useState("");
  useEffect(() => {
    setLink(linha?.link ?? "");
    setNotas(linha?.notas ?? "");
  }, [linha?.id, linha?.link, linha?.notas, semana]);

  const itens = record.itens_semana ?? [];
  const feitos = linha?.feitos ?? {};
  const atual = semanaAtual();

  const gravar = async (mud: Partial<Acompanhamento>) => {
    setSalvando(true);
    try {
      if (linha)
        await dataProvider.update("acompanhamentos", {
          id: linha.id,
          data: { ...mud, atualizado_em: new Date().toISOString() },
          previousData: linha,
        });
      else
        await dataProvider.create("acompanhamentos", {
          data: { contact_id: record.id, semana, feitos: {}, ...mud },
        });
      await refetch();
    } catch {
      notify("Não consegui salvar. Tente de novo.", { type: "error" });
    } finally {
      setSalvando(false);
    }
  };

  const feitosNa = (l: Acompanhamento) =>
    itens.filter((i) => l.feitos?.[i]).length;

  return (
    <Secao
      titulo={
        semana === atual
          ? "Esta semana"
          : `Semana de ${dataCurta(semana).slice(0, 5)}`
      }
      extra={
        <div className="flex items-center gap-1">
          <span className="mr-1 text-xs text-muted-foreground tabular-nums">
            {dataCurta(semana).slice(0, 5)} a{" "}
            {dataCurta(somaDias(semana, 6)).slice(0, 5)}
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Semana anterior"
            onClick={() => setSemana(somaDias(semana, -7))}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Semana seguinte"
            disabled={semana >= atual}
            onClick={() => setSemana(somaDias(semana, 7))}
          >
            <ChevronRight />
          </Button>
        </div>
      }
    >
      <ul className="flex flex-col gap-2">
        {itens.map((item) => (
          <li key={item}>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={!!feitos[item]}
                disabled={salvando}
                onCheckedChange={(v) =>
                  gravar({ feitos: { ...feitos, [item]: !!v } })
                }
              />
              {item}
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <Rotulo htmlFor="semana-link">Link desta semana</Rotulo>
          <Input
            id="semana-link"
            type="url"
            placeholder="https://"
            value={link}
            disabled={salvando}
            onChange={(e) => setLink(e.target.value)}
            onBlur={() => {
              if (link.trim() !== (linha?.link ?? ""))
                gravar({ link: link.trim() || null });
            }}
          />
        </div>
        <div className="flex flex-col gap-1 sm:row-span-2">
          <Rotulo htmlFor="semana-notas">Anotações</Rotulo>
          <Textarea
            id="semana-notas"
            rows={3}
            value={notas}
            disabled={salvando}
            onChange={(e) => setNotas(e.target.value)}
            onBlur={() => {
              if (notas.trim() !== (linha?.notas ?? ""))
                gravar({ notas: notas.trim() || null });
            }}
          />
        </div>
      </div>

      {linhas.some((l) => l.semana !== semana) ? (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-muted-foreground">
            Semanas anteriores
          </summary>
          <ul className="mt-2 flex flex-col divide-y">
            {linhas
              .filter((l) => l.semana !== semana)
              .map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    className="flex w-full items-baseline gap-3 py-1.5 text-left hover:bg-muted/50"
                    onClick={() => setSemana(l.semana)}
                  >
                    <span className="w-12 shrink-0 tabular-nums">
                      {dataCurta(l.semana).slice(0, 5)}
                    </span>
                    <span
                      className={`w-12 shrink-0 tabular-nums ${feitosNa(l) < itens.length ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`}
                    >
                      {feitosNa(l)} de {itens.length}
                    </span>
                    <span className="truncate text-muted-foreground">
                      {l.notas || l.link || ""}
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        </details>
      ) : null}
    </Secao>
  );
};

const Contrato = ({ record }: { record: Contact }) => {
  const notify = useNotify();
  const link = `${window.location.origin}${window.location.pathname}#/contrato/${record.contrato_token}`;
  const dados = record.dados_contrato ?? {};
  const copiar = (texto: string, aviso: string) =>
    navigator.clipboard
      .writeText(texto)
      .then(() => notify(aviso))
      .catch(() => notify("Não consegui copiar.", { type: "error" }));

  return (
    <Secao titulo="Contrato">
      {record.contrato_em ? (
        <div className="mb-4 rounded-md border p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm">
              Dados recebidos em {dataCurta(record.contrato_em)} (
              {record.contrato_tipo === "cnpj" ? "CNPJ" : "CPF"})
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                copiar(
                  Object.entries(dados)
                    .filter(([, v]) => v)
                    .map(([k, v]) => `${rotuloCampo(k)}: ${v}`)
                    .join("\n"),
                  "Dados copiados.",
                )
              }
            >
              <Copy /> Copiar dados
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
      <p className="mb-2 text-sm text-muted-foreground">
        {record.contrato_em
          ? "Se precisar corrigir, mande o mesmo link: o que ele enviar fica no lugar."
          : "Na hora do contrato, mande este link. O cliente escolhe CPF ou CNPJ, preenche, e os dados aparecem aqui."}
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
    </Secao>
  );
};
