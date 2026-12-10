import { BellRing } from "lucide-react";
import { useGetList } from "ra-core";
import { Link } from "react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import type { Company } from "../types";
import {
  ANTES_DO_1O,
  ANTES_DO_2O,
  LEMBRETE_ANALISANDO_LIBERADO,
  diaEHora,
  rotuloEtapa,
} from "./etapas";

// Lembretes que o agente vai mandar, do mais próximo ao mais distante.
export const ProximosLembretes = () => {
  const { data, isPending } = useGetList<Company>("companies", {
    filter: { "etapa@in": `(${ANTES_DO_2O.join(",")})` },
    sort: { field: "id", order: "ASC" },
    pagination: { page: 1, perPage: 100 },
  });
  const agora = Date.now();
  const lista = (data ?? [])
    .map((c) => ({
      c,
      em: ANTES_DO_1O.includes(c.etapa ?? "") ? c.lembrete1_em : c.lembrete2_em,
    }))
    // demonstração e proposta sem data vão no automático: 13h do dia útil seguinte à mudança
    .filter((x) => x.em || x.c.etapa !== "analisando")
    .sort(
      (a, b) =>
        (a.em ? Date.parse(a.em) : Infinity) -
        (b.em ? Date.parse(b.em) : Infinity),
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BellRing className="w-5 h-5" />
          Próximos lembretes
        </CardTitle>
      </CardHeader>
      <CardContent className="text-sm">
        {isPending ? null : !lista.length ? (
          <p className="text-muted-foreground">
            Nenhum lembrete marcado. Quando você mudar um lead para Proposta
            enviada, Demonstração enviada ou Analisando com data, ele aparece
            aqui.
          </p>
        ) : (
          <ul className="flex flex-col divide-y">
            {lista.slice(0, 12).map(({ c, em }) => {
              const segura =
                (c.etapa ?? "").startsWith("analisando") &&
                !LEMBRETE_ANALISANDO_LIBERADO;
              const qual = ANTES_DO_1O.includes(c.etapa ?? "") ? "1º" : "2º";
              return (
                <li key={c.id} className="py-2 first:pt-0 last:pb-0">
                  <Link
                    to={`/companies/${c.id}/show`}
                    className="flex justify-between gap-3 hover:underline"
                  >
                    <span className="truncate font-medium">{c.name}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {!em
                        ? "automático"
                        : Date.parse(em) <= agora
                          ? "agora"
                          : diaEHora(em)}
                    </span>
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    {qual} lembrete · {rotuloEtapa(c.etapa)}
                    {segura ? " · espera você aprovar o texto" : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {lista.length > 12 ? (
          <p className="text-xs text-muted-foreground mt-2">
            E mais {lista.length - 12}.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
};
