import { expect, test } from "vitest";
import {
  cnpjValido,
  cpfValido,
  enderecoDoCep,
  problema,
  textoParaContrato,
} from "./contrato";
test("documentos", () => {
  expect(cpfValido("529.982.247-25")).toBe(true);
  expect(cpfValido("529.982.247-24")).toBe(false);
  expect(cpfValido("111.111.111-11")).toBe(false);
  expect(cnpjValido("11.222.333/0001-81")).toBe(true);
  expect(cnpjValido("11.222.333/0001-80")).toBe(false);
  expect(cnpjValido("12.ABC.345/01DE-35")).toBe(true);
  expect(cnpjValido("12.abc.345/01de-35")).toBe(true);
  expect(cnpjValido("12.ABC.345/01DE-34")).toBe(false);
  expect(problema("cep", "45650-000", true)).toBe("");
  expect(problema("uf", "Bahia", true)).not.toBe("");
  expect(problema("complemento", "", false)).toBe("");
});
test("texto para o contrato", () => {
  const t = textoParaContrato(
    "cnpj",
    {
      razao_social: "Pousada X Ltda",
      cnpj: "11.222.333/0001-81",
      complemento: "",
    },
    [
      ["Empresa", "Pousada X"],
      ["Valor", null],
      ["Anotações", "R$ 600 com inglês"],
    ],
  );
  expect(t).toContain(
    "Contratante (empresa, CNPJ)\nRazão social: Pousada X Ltda\nCNPJ: 11.222.333/0001-81\n",
  );
  expect(t).toContain(
    "Negociação\nEmpresa: Pousada X\nAnotações: R$ 600 com inglês",
  );
  expect(t).not.toContain("Complemento");
  expect(t).not.toContain("Valor");
});
test("endereço pelo CEP", () => {
  expect(
    enderecoDoCep({
      cep: "45650-000",
      logradouro: "",
      bairro: "",
      localidade: "Ilhéus",
      uf: "BA",
    }),
  ).toEqual({ endereco: "", bairro: "", cidade: "Ilhéus", uf: "BA" });
  expect(enderecoDoCep({ erro: "true" })).toBeNull();
  expect(enderecoDoCep(null)).toBeNull();
});
