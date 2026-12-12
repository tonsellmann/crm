import { Bot } from "lucide-react";
import { useGetOne, useNotify, useUpdate } from "ra-core";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

type Controle = {
  id: number;
  ativo: boolean | null;
  pausado: boolean | null;
  motivo: string | null;
  ultimo_ciclo: string | null;
  lido_em: string | null;
  erro: string | null;
  enviar: Record<string, unknown> | null;
};

type Resumo = {
  id: number;
  na_fila: number;
  aguardando: number;
  em_conversa: number;
  fecharam: number;
  contatos_24h: number;
};

// limite de primeiros contatos do agente em 24 h corridas: 45, e 40 no sábado (fila_local.py)
const limite24h = () => (new Date().getDay() === 6 ? 40 : 45);

const minutos = (iso?: string | null) =>
  iso
    ? Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
    : null;

const ha = (n: number | null) =>
  n === null
    ? ""
    : n < 1
      ? "agora"
      : n < 120
        ? `há ${n} min`
        : `há ${Math.round(n / 60)} h`;

// Liga, desliga e pausa o agente (documento controle/envio no banco dele) e mostra os números do dia.
export const AgenteCard = () => {
  const { data: c } = useGetOne<Controle>(
    "agente_controle",
    { id: 1 },
    { refetchInterval: 30_000 },
  );
  const { data: r } = useGetOne<Resumo>(
    "agente_resumo",
    { id: 1 },
    { refetchInterval: 60_000 },
  );
  const [update, { isPending }] = useUpdate();
  const notify = useNotify();
  const [pausando, setPausando] = useState(false);
  const [motivo, setMotivo] = useState("");
  if (!c) return null;

  const mudar = (data: Partial<Controle>) =>
    update(
      "agente_controle",
      { id: 1, data, previousData: c },
      {
        mutationMode: "pessimistic",
        onSuccess: () => notify("Enviado. O agente obedece em até 2 minutos."),
        onError: () =>
          notify("Não consegui mudar o agente. Tente de novo.", {
            type: "error",
          }),
      },
    );

  const semSinal = minutos(c.ultimo_ciclo);
  const rodando = c.ativo && !c.pausado;
  const estado = !c.lido_em
    ? "Sem contato com o banco do agente"
    : !c.ativo
      ? "Desligado"
      : c.pausado
        ? `Pausado${c.motivo ? `: ${c.motivo}` : ""}`
        : "Ligado";
  const cor =
    !c.lido_em || !c.ativo
      ? "bg-muted-foreground"
      : c.pausado
        ? "bg-amber-500"
        : "bg-green-600";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bot className="w-5 h-5" />
          Agente de prospecção
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <div className="flex items-center gap-2" role="status">
          <span className={`inline-block w-2.5 h-2.5 rounded-full ${cor}`} />
          <span className="font-medium">{estado}</span>
        </div>
        {rodando && semSinal !== null && semSinal > 5 ? (
          <p className="text-amber-700 dark:text-amber-400">
            Último ciclo do agente {ha(semSinal)}. Confira se o WhatsApp ou o
            servidor caiu.
          </p>
        ) : null}
        {c.erro ? (
          <p className="text-destructive">Sincronização: {c.erro}</p>
        ) : null}
        {c.enviar ? (
          <p className="text-muted-foreground">
            Enviando sua mudança ao agente…
          </p>
        ) : null}

        <label className="flex items-center justify-between gap-2">
          <span>Agente ligado</span>
          <Switch
            checked={!!c.ativo}
            disabled={isPending}
            onCheckedChange={(v) => mudar({ ativo: !!v })}
          />
        </label>

        {c.pausado ? (
          <Button
            variant="outline"
            disabled={isPending}
            onClick={() => mudar({ pausado: false, motivo: null })}
          >
            Tirar a pausa
          </Button>
        ) : pausando ? (
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              mudar({
                pausado: true,
                motivo: motivo.trim() || "Pausado pelo CRM",
              });
              setPausando(false);
              setMotivo("");
            }}
          >
            <Input
              autoFocus
              placeholder="Motivo da pausa"
              aria-label="Motivo da pausa"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
            <div className="flex gap-2">
              <Button type="submit" disabled={isPending}>
                Pausar agora
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setPausando(false)}
              >
                Cancelar
              </Button>
            </div>
          </form>
        ) : (
          <Button
            variant="outline"
            disabled={isPending}
            onClick={() => setPausando(true)}
          >
            Pausar o agente
          </Button>
        )}
        <p className="text-xs text-muted-foreground">
          Com a pausa, nada sai e o agente não responde ninguém.
        </p>

        {r ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 pt-2 border-t">
            <div className="col-span-2">
              <dt className="text-xs text-muted-foreground">
                Primeiros contatos nas últimas 24 h
              </dt>
              <dd className="font-medium">
                {r.contatos_24h} de {limite24h()}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Na fila</dt>
              <dd className="font-medium">{r.na_fila}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                Aguardando resposta
              </dt>
              <dd className="font-medium">{r.aguardando}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Em conversa</dt>
              <dd className="font-medium">{r.em_conversa}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Fecharam</dt>
              <dd className="font-medium">{r.fecharam}</dd>
            </div>
          </dl>
        ) : null}
        {c.lido_em ? (
          <p className="text-xs text-muted-foreground">
            Dados do agente lidos {ha(minutos(c.lido_em))}.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
};
