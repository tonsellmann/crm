-- Dados do contrato no lead (pedido do Ton em 10/12/2026): o formulário vai na negociação, antes de o lead
-- virar cliente. O cliente continua vendo os mesmos dados, lidos da empresa dele.
alter table public.companies
  add column if not exists contrato_token uuid not null default gen_random_uuid() unique,
  add column if not exists contrato_tipo text check (contrato_tipo in ('cpf', 'cnpj')),
  add column if not exists dados_contrato jsonb,
  add column if not exists contrato_em timestamptz;

-- link de cliente já mandado continua valendo
update public.companies c set contrato_token = co.contrato_token, contrato_tipo = co.contrato_tipo,
  dados_contrato = co.dados_contrato, contrato_em = co.contrato_em
from public.contacts co where co.company_id = c.id;

create or replace view public.companies_summary with (security_invoker = on) as
select c.id, c.created_at, c.name, c.sector, c.size, c.linkedin_url, c.website, c.phone_number, c.address,
  c.zipcode, c.city, c.state_abbr, c.sales_id, c.context_links, c.country, c.description, c.revenue,
  c.tax_identifier, c.logo,
  count(distinct d.id) as nb_deals,
  count(distinct co.id) as nb_contacts,
  c.lead_id, c.etapa, c.obs, c.retomar_em, c.agente_s, c.primeiro_contato, c.segundo_contato, c.enviar_agente,
  c.lembrete1_em, c.lembrete2_em, c.contrato_token, c.contrato_tipo, c.dados_contrato, c.contrato_em
from public.companies c
left join public.deals d on c.id = d.company_id
left join public.contacts co on c.id = co.company_id
group by c.id;

create or replace view public.contacts_summary with (security_invoker = on) as
select co.id, co.first_name, co.last_name, co.gender, co.title, co.background, co.avatar, co.first_seen, co.last_seen,
  co.has_newsletter, co.status, co.tags, co.company_id, co.sales_id, co.linkedin_url, co.email_jsonb, co.phone_jsonb,
  jsonb_path_query_array(co.email_jsonb, '$[*]."email"')::text as email_fts,
  jsonb_path_query_array(co.phone_jsonb, '$[*]."number"')::text as phone_fts,
  c.name as company_name,
  count(distinct t.id) filter (where t.done_date is null) as nb_tasks,
  co.servico, co.valor_mensal, co.vencimento, co.link_aprovacao, co.itens_semana, c.contrato_token,
  c.contrato_tipo, c.dados_contrato, c.contrato_em
from public.contacts co
left join public.tasks t on co.id = t.contact_id
left join public.companies c on co.company_id = c.id
group by co.id, c.id;

create or replace function public.contrato_formulario(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('empresa', c.name, 'preenchido', c.contrato_em is not null)
  from public.companies c
  where c.contrato_token = p_token
$$;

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
                    'complemento', 'bairro', 'cidade', 'uf'];
    obrigatorios := array['nome', 'cpf', 'email', 'telefone', 'cep', 'endereco', 'bairro', 'cidade', 'uf'];
  elsif p_tipo = 'cnpj' then
    campos := array['razao_social', 'nome_fantasia', 'cnpj', 'representante', 'representante_cpf',
                    'representante_cargo', 'email', 'telefone', 'cep', 'endereco', 'complemento', 'bairro', 'cidade', 'uf'];
    obrigatorios := array['razao_social', 'cnpj', 'representante', 'representante_cpf', 'email', 'telefone', 'cep',
                          'endereco', 'bairro', 'cidade', 'uf'];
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

revoke all on function public.contrato_formulario(uuid) from public;
revoke all on function public.enviar_contrato(uuid, text, jsonb) from public;
grant execute on function public.contrato_formulario(uuid) to anon, authenticated;
grant execute on function public.enviar_contrato(uuid, text, jsonb) to anon, authenticated;
