import { ListChecks } from "lucide-react";
import { useState } from "react";
import { useGetList } from "ra-core";
import { Link } from "react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import type { Acompanhamento, Company, Contact, Deal } from "../types";
import { semanaAtual } from "../clientes/semana";
import { dataCurta, hojeNaBahia } from "./etapas";

type Item = {
  id: string;
  nome: string;
  para: string;
  quando: string;
  atrasado?: boolean;
};
type Grupo = { titulo: string; dica: string; itens: Item[] };

const dias = (iso?: string | null) =>
  iso ? Math.floor((Date.now() - Date.parse(iso)) / 86400000) : 0;
const ha = (n: number) =>
  n <= 0 ? "hoje" : n === 1 ? "ontem" : `há ${n} dias`;

const ETAPAS_DO_FUNIL = [
  "respondeu",
  "pediu-demo",
  "analisando-sem-resposta",
  "demo-sem-resposta",
  "proposta-sem-resposta",
  "negociando",
  "esperando-aprovacao",
];

// O que o Ton precisa fazer hoje, do mais urgente ao menos (pedido do Ton em 10/12/2026:
// "não posso enviar uma demonstração e simplesmente esquecer").
export const Hoje = () => {
  const hoje = hojeNaBahia();
  const semana = semanaAtual();
  const { data: deals = [], isPending } = useGetList<Deal>("deals", {
    filter: {
      "archived_at@is": null,
      "stage@in": `(${ETAPAS_DO_FUNIL.join(",")})`,
    },
    sort: { field: "updated_at", order: "ASC" },
    pagination: { page: 1, perPage: 300 },
  });
  const { data: empresas = [] } = useGetList<Company>("companies", {
    filter: { "etapa@in": "(analisando,vai-fechar,interesse-futuro)" },
    sort: { field: "retomar_em", order: "ASC" },
    pagination: { page: 1, perPage: 300 },
  });
  const { data: clientes = [] } = useGetList<Contact>("contacts", {
    filter: {},
    sort: { field: "last_seen", order: "DESC" },
    pagination: { page: 1, perPage: 300 },
  });
  // os dados do contrato ficam no lead (10/12/2026): avisa quem mandou o formulário nos últimos 7 dias
  const [seteDias] = useState(() =>
    new Date(Date.now() - 7 * 86400000).toISOString(),
  );
  const { data: contratos = [] } = useGetList<Company>("companies", {
    filter: { "contrato_em@gte": seteDias },
    sort: { field: "contrato_em", order: "DESC" },
    pagination: { page: 1, perPage: 50 },
  });
  const { data: semanas = [] } = useGetList<Acompanhamento>("acompanhamentos", {
    filter: { semana },
    sort: { field: "id", order: "ASC" },
    pagination: { page: 1, perPage: 300 },
  });

  const doFunil = (
    etapas: string[],
    quando: (d: Deal) => Item["quando"],
    atraso = 1,
  ): Item[] =>
    deals
      .filter((d) => etapas.includes(d.stage))
      .map((d) => ({
        id: `d${d.id}`,
        nome: d.name,
        para: `/companies/${d.company_id}/show`,
        quando: quando(d),
        atrasado: dias(d.updated_at) >= atraso,
      }));
  const daEmpresa = (c: Company, quando: string, atrasado?: boolean): Item => ({
    id: `c${c.id}`,
    nome: c.name,
    para: `/companies/${c.id}/show`,
    quando,
    atrasado,
  });

  const grupos: Grupo[] = [
    {
      titulo: "Responder",
      dica: "Gente que escreveu e espera você.",
      itens: doFunil(
        ["respondeu"],
        (d) => `escreveu ${ha(dias(d.updated_at))}`,
      ),
    },
    {
      titulo: "Montar a demonstração",
      dica: "Pediram a demonstração. Ao mandar o link na conversa, o agente muda a situação sozinho.",
      itens: doFunil(["pediu-demo"], (d) => `pediu ${ha(dias(d.updated_at))}`),
    },
    {
      titulo: "Retomar hoje",
      dica: "Combinou de voltar a falar nesta data.",
      itens: empresas
        .filter(
          (c) =>
            c.etapa !== "analisando" && (!c.retomar_em || c.retomar_em <= hoje),
        )
        .map((c) =>
          daEmpresa(
            c,
            !c.retomar_em
              ? "sem data: escolha uma"
              : c.retomar_em === hoje
                ? c.etapa === "vai-fechar"
                  ? "fechar hoje"
                  : "voltar a falar hoje"
                : `atrasada desde ${dataCurta(c.retomar_em).slice(0, 5)}`,
            !c.retomar_em || c.retomar_em < hoje,
          ),
        ),
    },
    {
      titulo: "Não respondeu: decidir",
      dica: "Os lembretes acabaram. Ligue, marque interesse futuro ou encerre.",
      itens: doFunil(
        [
          "analisando-sem-resposta",
          "demo-sem-resposta",
          "proposta-sem-resposta",
        ],
        (d) => `parou ${ha(dias(d.updated_at))}`,
        3,
      ),
    },
    {
      titulo: "Analisando sem lembrete",
      dica: "Sem data, o agente não cobra. Escolha a data do 1º lembrete.",
      itens: empresas
        .filter((c) => c.etapa === "analisando" && !c.lembrete1_em)
        .map((c) => daEmpresa(c, "sem data")),
    },
    {
      titulo: "Acompanhamento da semana",
      dica: "Clientes com itens da semana ainda não marcados.",
      itens: clientes
        .filter((c) => c.itens_semana?.length)
        .map((c) => {
          const feitos =
            semanas.find((s) => s.contact_id === c.id)?.feitos ?? {};
          const n = c.itens_semana!.filter((i) => feitos[i]).length;
          return { c, n, total: c.itens_semana!.length };
        })
        .filter((x) => x.n < x.total)
        .map(({ c, n, total }) => ({
          id: `k${c.id}`,
          nome: `${c.first_name} ${c.last_name}`.trim(),
          para: `/contacts/${c.id}/show`,
          quando: `${n} de ${total} feitos`,
        })),
    },
    {
      titulo: "Negociação parada",
      dica: "Em Negociando há 3 dias ou mais sem mudança.",
      itens: doFunil(
        ["negociando"],
        (d) => `parada ${ha(dias(d.updated_at))}`,
        3,
      ).filter((i) => i.atrasado),
    },
    {
      titulo: "Cobrar a aprovação",
      dica: "Site pronto há 3 dias ou mais, esperando o cliente aprovar.",
      itens: doFunil(
        ["esperando-aprovacao"],
        (d) => `esperando ${ha(dias(d.updated_at))}`,
        3,
      ).filter((i) => i.atrasado),
    },
    {
      titulo: "Fazer o contrato",
      dica: "Os dados do formulário chegaram nos últimos 7 dias.",
      itens: contratos.map((c) => ({
        id: `t${c.id}`,
        nome: c.name,
        para: `/companies/${c.id}/show`,
        quando: `dados ${ha(dias(c.contrato_em))}`,
      })),
    },
  ].filter((g) => g.itens.length);

  const total = grupos.reduce((n, g) => n + g.itens.length, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ListChecks className="w-5 h-5" />
          Hoje
          {total ? (
            <span className="text-sm font-normal text-muted-foreground tabular-nums">
              {total} {total === 1 ? "pendência" : "pendências"}
            </span>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-sm">
        {isPending ? null : !grupos.length ? (
          <p className="text-muted-foreground">
            Nada pendente agora. Quando um lead escrever, pedir a demonstração
            ou parar de responder, ele aparece aqui.
          </p>
        ) : (
          <div className="flex flex-col gap-5">
            {grupos.map((g) => (
              <section key={g.titulo}>
                <h3 className="flex items-baseline gap-2 font-medium">
                  {g.titulo}
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {g.itens.length}
                  </span>
                </h3>
                <p className="text-xs text-muted-foreground">{g.dica}</p>
                <ul className="mt-1 flex flex-col divide-y">
                  {g.itens.slice(0, 8).map((i) => (
                    <li key={i.id}>
                      <Link
                        to={i.para}
                        className="flex justify-between gap-3 py-1.5 hover:underline"
                      >
                        <span className="truncate">{i.nome}</span>
                        <span
                          className={`shrink-0 ${i.atrasado ? "text-destructive font-medium" : "text-muted-foreground"}`}
                        >
                          {i.quando}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                {g.itens.length > 8 ? (
                  <Link
                    to="/deals"
                    className="text-xs text-muted-foreground hover:underline"
                  >
                    E mais {g.itens.length - 8} no funil
                  </Link>
                ) : null}
              </section>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
