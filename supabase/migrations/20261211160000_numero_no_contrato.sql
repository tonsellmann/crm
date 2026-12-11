-- Número separado da rua no formulário do contrato (pedido do Ton em 10/12/2026). "s/n" vale.
create or replace function public.enviar_contrato(p_token uuid, p_tipo text, p_dados jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  empresa public.companies;
  campos text[];
  obrigatorios text[];
  limpo jsonb := '{}';
  v text;
begin
  select * into empresa from public.companies where contrato_token = p_token;
  if empresa.id is null then
    raise exception 'Este link não vale mais. Peça um novo.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_dados) is distinct from 'object' then
    raise exception 'Dados inválidos.' using errcode = '22023';
  end if;
  if p_tipo = 'cpf' then
    campos := array['nome', 'cpf', 'rg', 'estado_civil', 'profissao', 'email', 'telefone', 'cep', 'endereco',
                    'numero', 'complemento', 'bairro', 'cidade', 'uf'];
    obrigatorios := array['nome', 'cpf', 'email', 'telefone', 'cep', 'endereco', 'numero', 'bairro', 'cidade', 'uf'];
  elsif p_tipo = 'cnpj' then
    campos := array['razao_social', 'nome_fantasia', 'cnpj', 'representante', 'representante_cpf',
                    'representante_cargo', 'email', 'telefone', 'cep', 'endereco', 'numero', 'complemento', 'bairro', 'cidade', 'uf'];
    obrigatorios := array['razao_social', 'cnpj', 'representante', 'representante_cpf', 'email', 'telefone', 'cep',
                          'endereco', 'numero', 'bairro', 'cidade', 'uf'];
  else
    raise exception 'Escolha CPF ou CNPJ.' using errcode = '22023';
  end if;
  foreach v in array campos loop
    if left(trim(coalesce(p_dados->>v, '')), 200) <> '' then
      limpo := limpo || jsonb_build_object(v, left(trim(p_dados->>v), 200));
    elsif v = any(obrigatorios) then
      raise exception 'Falta preencher: %.', v using errcode = '22023';
    end if;
  end loop;
  if not agente.doc_valido(coalesce(limpo->>'cpf', limpo->>'cnpj'), p_tipo)
     or (p_tipo = 'cnpj' and not agente.doc_valido(limpo->>'representante_cpf', 'cpf')) then
    raise exception 'Confira o número do %: os dígitos não conferem.', upper(p_tipo) using errcode = '22023';
  end if;
  if limpo->>'email' !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Confira o e-mail.' using errcode = '22023';
  end if;
  if regexp_replace(limpo->>'cep', '\D', '', 'g') !~ '^\d{8}$' or limpo->>'uf' !~* '^[a-z]{2}$'
     or regexp_replace(limpo->>'telefone', '\D', '', 'g') !~ '^\d{10,13}$' then
    raise exception 'Confira o CEP, o estado (UF) e o telefone.' using errcode = '22023';
  end if;
  -- só a coluna do contrato: não passa pelo agente (marcar_envio olha etapa, obs e datas)
  update public.companies set contrato_tipo = p_tipo, dados_contrato = limpo, contrato_em = now()
  where id = empresa.id;
end
$$;
