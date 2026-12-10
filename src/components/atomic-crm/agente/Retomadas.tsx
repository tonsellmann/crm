import { CalendarClock } from "lucide-react";
import { useGetList } from "ra-core";
import { Link } from "react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import type { Company } from "../types";
import { dataCurta, hojeNaBahia, rotuloEtapa } from "./etapas";

// Próximas retomadas combinadas (campo retomar_em), as atrasadas primeiro.
export const Retomadas = () => {
  const { data, total } = useGetList<Company>("companies", {
    filter: { "retomar_em@gte": "1900-01-01" },
    sort: { field: "retomar_em", order: "ASC" },
    pagination: { page: 1, perPage: 10 },
  });
  const hoje = hojeNaBahia();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarClock className="w-5 h-5" />
          Retomadas
        </CardTitle>
      </CardHeader>
      <CardContent className="text-sm">
        {!data?.length ? (
          <p className="text-muted-foreground">Nenhuma retomada marcada.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.map((c) => {
              const dia = c.retomar_em ?? "";
              const quando =
                dia < hoje ? "atrasada" : dia === hoje ? "hoje" : "";
              return (
                <li key={c.id}>
                  <Link
                    to={`/companies/${c.id}/show`}
                    className="flex justify-between gap-2 hover:underline"
                  >
                    <span className="truncate">{c.name}</span>
                    <span
                      className={
                        quando
                          ? "text-destructive font-medium shrink-0"
                          : "text-muted-foreground shrink-0"
                      }
                    >
                      {quando === "atrasada"
                        ? `atrasada desde ${dataCurta(dia).slice(0, 5)}`
                        : quando === "hoje"
                          ? "hoje"
                          : dataCurta(dia)}
                    </span>
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    {rotuloEtapa(c.etapa)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {total && total > 10 ? (
          <p className="text-xs text-muted-foreground mt-2">
            E mais {total - 10}. Use o filtro de situação na lista de empresas.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
};
