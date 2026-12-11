import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { getSupabaseClient } from "../providers/supabase/supabase";
import { CAMPOS, buscarCep, problema } from "./contrato";

type Info = { empresa: string; preenchido: boolean };

// Página aberta, sem login: o cliente escolhe CPF ou CNPJ e manda os dados do contrato.
// Quem confere e grava é public.enviar_contrato no banco; aqui só ajudamos a acertar antes de enviar.
const FormularioContrato = () => {
  const { token = "" } = useParams();
  const [info, setInfo] = useState<Info | "erro" | null>(null);
  const [tipo, setTipo] = useState<"cpf" | "cnpj" | null>(null);
  const [dados, setDados] = useState<Record<string, string>>({});
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [cepAviso, setCepAviso] = useState("");
  const doCep = useRef<Record<string, string>>({});

  // CEP com 8 números: busca rua, bairro, cidade e UF. Não apaga o que a pessoa já digitou,
  // só troca o que veio de um CEP anterior.
  const procurarCep = (cep: string) => {
    const d = cep.replace(/\D/g, "");
    if (d.length !== 8) return setCepAviso("");
    setCepAviso("Buscando o endereço…");
    buscarCep(d).then((end) => {
      if (!end)
        return setCepAviso("Não achei esse CEP. Preencha os campos abaixo.");
      const usar = Object.entries(end).filter(([, v]) => v);
      setDados((atual) => {
        if ((atual.cep ?? "").replace(/\D/g, "") !== d) return atual; // o CEP mudou durante a busca
        const novo = { ...atual };
        for (const [k, v] of usar)
          if (!(atual[k] ?? "").trim() || atual[k] === doCep.current[k])
            novo[k] = v;
        return novo;
      });
      doCep.current = end;
      setErros((e) => ({
        ...e,
        ...Object.fromEntries(usar.map(([k]) => [k, ""])),
      }));
      setCepAviso(
        end.endereco
          ? "Rua, bairro e cidade preenchidos pelo CEP. Confira e coloque o número."
          : "Cidade preenchida pelo CEP. Coloque a rua e o número.",
      );
    });
  };

  useEffect(() => {
    getSupabaseClient()
      .rpc("contrato_formulario", { p_token: token })
      .then(({ data, error }) => setInfo(error || !data ? "erro" : data));
  }, [token]);

  const campos = tipo ? CAMPOS[tipo] : [];

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    const novos = Object.fromEntries(
      campos
        .map((c) => [c.k, problema(c.k, dados[c.k] ?? "", c.obrigatorio)])
        .filter(([, p]) => p),
    );
    setErros(novos);
    setErroGeral("");
    if (Object.keys(novos).length) {
      document.getElementById(`campo-${Object.keys(novos)[0]}`)?.focus();
      return;
    }
    setEnviando(true);
    const limpos = Object.fromEntries(
      campos.map((c) => [c.k, (dados[c.k] ?? "").trim()]),
    );
    const { error } = await getSupabaseClient().rpc("enviar_contrato", {
      p_token: token,
      p_tipo: tipo,
      p_dados: limpos,
    });
    setEnviando(false);
    if (error)
      setErroGeral(
        error.message ||
          "Não consegui enviar. Confira os dados e tente de novo.",
      );
    else setEnviado(true);
  };

  return (
    <main className="min-h-svh bg-muted/40 px-4 py-10">
      <div className="mx-auto max-w-xl">
        <p className="text-sm font-medium text-muted-foreground">OperaLume</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          Dados para o contrato
        </h1>

        {info === null ? (
          <p className="mt-6 text-muted-foreground">Carregando…</p>
        ) : info === "erro" ? (
          <p className="mt-6">
            Este link não vale mais. Peça um novo para quem te mandou.
          </p>
        ) : enviado ? (
          <div className="mt-6 rounded-xl border bg-background p-6">
            <h2 className="text-lg font-semibold">Recebemos seus dados</h2>
            <p className="mt-2 text-muted-foreground">
              Obrigado! Com eles a gente prepara o contrato de {info.empresa} e
              te manda para assinar.
            </p>
          </div>
        ) : (
          <form
            noValidate
            onSubmit={enviar}
            className="mt-6 flex flex-col gap-6 rounded-xl border bg-background p-6"
          >
            <div>
              <p className="text-muted-foreground">
                Contrato de{" "}
                <strong className="text-foreground">{info.empresa}</strong>. Os
                dados vão direto para a OperaLume e servem só para fazer o
                contrato.
              </p>
              {info.preenchido ? (
                <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">
                  Os dados já foram enviados uma vez. Se mandar de novo, os
                  novos ficam no lugar.
                </p>
              ) : null}
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 font-medium">
                O contrato vai ser no nome de
              </legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ["cpf", "Pessoa física", "com CPF"],
                    ["cnpj", "Empresa", "com CNPJ"],
                  ] as const
                ).map(([v, titulo, sub]) => (
                  <label
                    key={v}
                    className={`flex cursor-pointer flex-col rounded-lg border p-3 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 ${tipo === v ? "border-primary bg-primary/5" : "hover:bg-muted"}`}
                  >
                    <input
                      type="radio"
                      name="tipo"
                      value={v}
                      checked={tipo === v}
                      onChange={() => {
                        setTipo(v);
                        setErros({});
                      }}
                      className="sr-only"
                    />
                    <span className="font-medium">{titulo}</span>
                    <span className="text-sm text-muted-foreground">{sub}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            {tipo ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  {campos.map((c) => {
                    const largo = ![
                      "uf",
                      "cep",
                      "numero",
                      "complemento",
                      "rg",
                    ].includes(c.k);
                    return (
                      <div
                        key={c.k}
                        className={`flex flex-col gap-1 ${largo ? "sm:col-span-2" : ""}`}
                      >
                        <label htmlFor={`campo-${c.k}`} className="text-sm">
                          {c.label}
                          {c.obrigatorio ? null : (
                            <span className="text-muted-foreground">
                              {" "}
                              (se tiver)
                            </span>
                          )}
                        </label>
                        <Input
                          id={`campo-${c.k}`}
                          name={c.k}
                          autoComplete={c.auto ?? "off"}
                          inputMode={
                            c.numerico
                              ? "numeric"
                              : c.k === "email"
                                ? "email"
                                : undefined
                          }
                          maxLength={c.k === "uf" ? 2 : 200}
                          value={dados[c.k] ?? ""}
                          aria-invalid={!!erros[c.k]}
                          aria-describedby={
                            erros[c.k] ? `erro-${c.k}` : undefined
                          }
                          onChange={(e) => {
                            setDados({
                              ...dados,
                              [c.k]:
                                c.k === "uf"
                                  ? e.target.value.toUpperCase()
                                  : e.target.value,
                            });
                            if (c.k === "cep") procurarCep(e.target.value);
                          }}
                          onBlur={() => {
                            if (!erros[c.k]) return;
                            setErros({
                              ...erros,
                              [c.k]: problema(
                                c.k,
                                dados[c.k] ?? "",
                                c.obrigatorio,
                              ),
                            });
                          }}
                        />
                        {erros[c.k] ? (
                          <p
                            id={`erro-${c.k}`}
                            className="text-sm text-destructive"
                          >
                            {erros[c.k]}
                          </p>
                        ) : null}
                        {c.k === "cep" ? (
                          <p
                            aria-live="polite"
                            className="text-sm text-muted-foreground"
                          >
                            {erros.cep ? "" : cepAviso}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
                {erroGeral ? (
                  <p role="alert" className="text-sm text-destructive">
                    {erroGeral}
                  </p>
                ) : null}
                <Button type="submit" size="lg" disabled={enviando}>
                  {enviando ? "Enviando…" : "Enviar dados"}
                </Button>
              </>
            ) : null}
          </form>
        )}
      </div>
    </main>
  );
};

FormularioContrato.path = "/contrato/:token";

export default FormularioContrato;
