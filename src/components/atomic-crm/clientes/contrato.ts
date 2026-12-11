// Campos do formulário do contrato. Os mesmos nomes e obrigatórios de public.enviar_contrato no banco.
export type Campo = {
  k: string;
  label: string;
  obrigatorio?: boolean;
  auto?: string;
  numerico?: boolean;
};

const ENDERECO: Campo[] = [
  { k: "email", label: "E-mail", obrigatorio: true, auto: "email" },
  {
    k: "telefone",
    label: "Telefone com DDD",
    obrigatorio: true,
    auto: "tel",
    numerico: true,
  },
  {
    k: "cep",
    label: "CEP",
    obrigatorio: true,
    auto: "postal-code",
    numerico: true,
  },
  // rua e número separados (pedido do Ton em 10/12/2026); a chave continua "endereco" por causa do banco
  { k: "endereco", label: "Rua", obrigatorio: true, auto: "address-line1" },
  { k: "numero", label: "Número", obrigatorio: true },
  { k: "complemento", label: "Complemento", auto: "address-line2" },
  { k: "bairro", label: "Bairro", obrigatorio: true },
  { k: "cidade", label: "Cidade", obrigatorio: true, auto: "address-level2" },
  { k: "uf", label: "Estado (UF)", obrigatorio: true, auto: "address-level1" },
];

export const CAMPOS: Record<"cpf" | "cnpj", Campo[]> = {
  cpf: [
    { k: "nome", label: "Nome completo", obrigatorio: true, auto: "name" },
    { k: "cpf", label: "CPF", obrigatorio: true, numerico: true },
    { k: "rg", label: "RG" },
    { k: "estado_civil", label: "Estado civil" },
    { k: "profissao", label: "Profissão" },
    ...ENDERECO,
  ],
  cnpj: [
    {
      k: "razao_social",
      label: "Razão social",
      obrigatorio: true,
      auto: "organization",
    },
    { k: "nome_fantasia", label: "Nome fantasia" },
    { k: "cnpj", label: "CNPJ", obrigatorio: true },
    {
      k: "representante",
      label: "Nome do representante legal",
      obrigatorio: true,
    },
    {
      k: "representante_cpf",
      label: "CPF do representante",
      obrigatorio: true,
      numerico: true,
    },
    { k: "representante_cargo", label: "Cargo do representante" },
    ...ENDERECO,
  ],
};

const digitos = (v: string) => v.replace(/\D/g, "");

const dv = (base: string, pesos: (i: number) => number) => {
  const soma = [...base].reduce(
    (t, c, i) => t + (c.charCodeAt(0) - 48) * pesos(i),
    0,
  );
  return soma % 11 < 2 ? 0 : 11 - (soma % 11);
};

// CPF: dígito = (soma * 10) % 11 % 10, igual ao banco
export const cpfValido = (v: string) => {
  const d = digitos(v);
  return (
    d.length === 11 &&
    !/^(\d)\1+$/.test(d) &&
    [9, 10].every((n) => {
      const soma = [...d.slice(0, n)].reduce(
        (t, c, i) => t + Number(c) * (n + 1 - i),
        0,
      );
      return ((soma * 10) % 11) % 10 === Number(d[n]);
    })
  );
};

// CNPJ, inclusive o alfanumérico de 2026: letra vale o código ASCII menos 48
export const cnpjValido = (v: string) => {
  const c = v.toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c) || /^(.)\1+$/.test(c)) return false;
  const peso = (l: number) => (i: number) => ((l - 1 - i) % 8) + 2;
  return (
    dv(c.slice(0, 12), peso(12)) === Number(c[12]) &&
    dv(c.slice(0, 13), peso(13)) === Number(c[13])
  );
};

// Mensagem do campo com problema, ou "" se está certo. A conferência final é a do banco.
export const problema = (k: string, v: string, obrigatorio?: boolean) => {
  const t = v.trim();
  if (!t) return obrigatorio ? "Preencha este campo." : "";
  if ((k === "cpf" || k === "representante_cpf") && !cpfValido(t))
    return "Confira o CPF: os dígitos não conferem.";
  if (k === "cnpj" && !cnpjValido(t))
    return "Confira o CNPJ: os dígitos não conferem.";
  if (k === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t))
    return "Confira o e-mail.";
  if (k === "cep" && digitos(t).length !== 8) return "O CEP tem 8 números.";
  if (k === "uf" && !/^[A-Za-z]{2}$/.test(t)) return "Use a sigla, como BA.";
  if (k === "telefone" && !/^\d{10,13}$/.test(digitos(t)))
    return "Coloque o DDD e o número.";
  return "";
};

// Rótulo de cada campo, para mostrar os dados recebidos na página do cliente
export const rotuloCampo = (k: string) =>
  [...CAMPOS.cpf, ...CAMPOS.cnpj].find((c) => c.k === k)?.label ?? k;

type Par = [string, string | number | null | undefined];

// Texto pronto para colar e pedir o contrato (pedido do Ton em 10/12/2026): dados do formulário e da negociação.
export const textoParaContrato = (
  tipo: "cpf" | "cnpj" | null | undefined,
  dados: Record<string, string>,
  negocio: Par[],
) => {
  const linhas = (pares: Par[]) =>
    pares
      .filter(([, v]) => v != null && String(v).trim() !== "")
      .map(([k, v]) => `${k}: ${String(v).trim()}`);
  return [
    "Crie o contrato de prestação de serviço da OperaLume com os dados abaixo. Se faltar alguma informação, me pergunte antes de escrever.",
    "",
    tipo === "cnpj"
      ? "Contratante (empresa, CNPJ)"
      : "Contratante (pessoa física, CPF)",
    ...linhas(Object.entries(dados).map(([k, v]) => [rotuloCampo(k), v])),
    "",
    "Negociação",
    ...linhas(negocio),
  ].join("\n");
};

type Endereco = {
  endereco: string;
  bairro: string;
  cidade: string;
  uf: string;
};

// Resposta do ViaCEP no formato do formulário; null se o CEP não existe.
export const enderecoDoCep = (
  r: Record<string, unknown> | null,
): Endereco | null =>
  !r || r.erro
    ? null
    : {
        endereco: String(r.logradouro ?? ""),
        bairro: String(r.bairro ?? ""),
        cidade: String(r.localidade ?? ""),
        uf: String(r.uf ?? ""),
      };

// ViaCEP: gratuito e sem chave (pedido do Ton em 10/12/2026). Só o CEP sai do navegador; falha vira null.
export const buscarCep = async (cep: string) => {
  const d = digitos(cep);
  if (d.length !== 8) return null;
  try {
    const r = await fetch(`https://viacep.com.br/ws/${d}/json/`, {
      signal: AbortSignal.timeout(6000),
    });
    return r.ok ? enderecoDoCep(await r.json()) : null;
  } catch {
    return null;
  }
};
