-- Situações novas e Clientes (pedido do Ton em 11/12/2026).
-- "Retomar em data" vira duas: vai-fechar (disse que fecha numa data) e interesse-futuro (pode se interessar numa
-- data); nas duas o agente escreve sozinho na data. Depois de fechar: fechou (em produção) -> esperando-aprovacao
-- (site pronto, cliente aprovando) -> entregue. Quem chega a uma dessas três vira cliente (contato) sozinho.

alter table public.companies drop constraint if exists companies_etapa_check;

create or replace function agente.s_da_etapa(etapa text) returns text
language sql immutable set search_path = '' as $$
  select case
    when etapa = 'fila' then 'novo'
    when etapa = 'enviada' then 'enviado'
    when etapa = 'lembrete' then 'lembrete'
    when etapa in ('respondeu', 'vai-fechar', 'interesse-futuro') or etapa like 'analisando%' then 'respondeu'
    when etapa in ('fechou', 'esperando-aprovacao', 'entregue') then 'fechado'
    when etapa in ('sem-interesse', 'sem-whatsapp') then etapa
    when etapa = 'pediu-demo' or etapa like 'demo-%' or etapa like 'proposta-%' then 'interessado'
  end
$$;

-- Situação nova gravada pelo agente sem etapa -> etapa padrão. Situação desconhecida não mexe na etapa.
create or replace function agente.etapa_do_s(s text, retorno date) returns text
language sql stable set search_path = '' as $$
  select case coalesce(s, 'novo')
    when 'novo' then 'fila'
    when 'enviado' then 'enviada'
    when 'lembrete' then 'lembrete'
    when 'respondeu' then case when retorno > (now() at time zone 'America/Bahia')::date then 'interesse-futuro' else 'respondeu' end
    when 'interessado' then 'pediu-demo'
    when 'fechado' then 'fechou'
    when 'sem-interesse' then 'sem-interesse'
    when 'sem-whatsapp' then 'sem-whatsapp'
  end
$$;

create or replace function agente.marcar_envio() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  mud jsonb := '{}';
  escolheu1 boolean := new.lembrete1_em is distinct from old.lembrete1_em;
  escolheu2 boolean := new.lembrete2_em is distinct from old.lembrete2_em;
begin
  if new.lead_id is null or current_setting('agente.sincronizando', true) = 'sim' then
    return new;
  end if;
  if new.etapa is distinct from old.etapa then
    -- encerrado, cliente, analisando sem data ou saiu das datas combinadas: o agente não escreve mais na data antiga
    if new.etapa in ('fechou', 'esperando-aprovacao', 'entregue', 'sem-interesse', 'sem-whatsapp', 'analisando')
       or (old.etapa in ('vai-fechar', 'interesse-futuro') and new.etapa not in ('vai-fechar', 'interesse-futuro')) then
      new.retomar_em := null;
    end if;
    if new.etapa in ('demo-enviada', 'proposta-enviada') and not escolheu1 then
      new.lembrete1_em := agente.dia_util_seguinte(now(), time '13:00');
    elsif new.etapa = 'analisando' and not escolheu1 then
      new.lembrete1_em := null;
      if not escolheu2 then
        new.lembrete2_em := null;
      end if;
    end if;
  end if;
  if new.lembrete1_em is distinct from old.lembrete1_em and not escolheu2 then
    new.lembrete2_em := case when new.lembrete1_em is not null then
      agente.dia_util_seguinte(new.lembrete1_em, (new.lembrete1_em at time zone 'America/Bahia')::time) end;
  end if;

  if new.etapa is distinct from old.etapa and new.etapa is not null then
    mud := mud || jsonb_build_object('s', agente.s_da_etapa(new.etapa), 'etapa', new.etapa, 'etapaEm', agente.iso(now()));
  end if;
  if new.obs is distinct from old.obs then
    mud := mud || jsonb_build_object('obs', coalesce(new.obs, ''));
  end if;
  if new.retomar_em is distinct from old.retomar_em then
    mud := mud || jsonb_build_object('retornoEm', coalesce(new.retomar_em::text, ''));
  end if;
  if new.lembrete1_em is distinct from old.lembrete1_em then
    mud := mud || jsonb_build_object('lembrete1Em', coalesce(agente.iso(new.lembrete1_em), ''));
  end if;
  if new.lembrete2_em is distinct from old.lembrete2_em then
    mud := mud || jsonb_build_object('lembrete2Em', coalesce(agente.iso(new.lembrete2_em), ''));
  end if;
  if mud <> '{}' then
    new.enviar_agente := coalesce(old.enviar_agente, '{}') || mud;
  end if;
  return new;
end
$$;

-- Lead que fechou (ou foi além) vira cliente: um contato ligado à empresa, com o telefone dela.
create or replace function agente.virar_cliente() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.etapa in ('fechou', 'esperando-aprovacao', 'entregue')
     and not exists (select 1 from public.contacts where company_id = new.id) then
    insert into public.contacts (first_name, last_name, company_id, sales_id, phone_jsonb, email_jsonb,
      first_seen, last_seen, tags, has_newsletter)
    values (new.name, '', new.id, new.sales_id,
      case when nullif(trim(new.phone_number), '') is null then '[]'::jsonb
           else jsonb_build_array(jsonb_build_object('number', trim(new.phone_number), 'type', 'Work')) end,
      '[]'::jsonb, now(), now(), '{}', false);
  end if;
  return null;
end
$$;

drop trigger if exists agente_virar_cliente on public.companies;
create trigger agente_virar_cliente after insert or update of etapa on public.companies
  for each row execute function agente.virar_cliente();

update public.companies set etapa = case when coalesce(obs, '') ~* 'fech' then 'vai-fechar' else 'interesse-futuro' end
where etapa = 'retomar';

alter table public.companies add constraint companies_etapa_check check (etapa in (
  'fila', 'enviada', 'lembrete', 'respondeu',
  'analisando', 'analisando-lembrete-1', 'analisando-lembrete-2', 'analisando-sem-resposta', 'pediu-demo',
  'demo-enviada', 'demo-lembrete-1', 'demo-lembrete-2', 'demo-sem-resposta',
  'proposta-enviada', 'proposta-lembrete-1', 'proposta-lembrete-2', 'proposta-sem-resposta',
  'vai-fechar', 'interesse-futuro', 'fechou', 'esperando-aprovacao', 'entregue', 'sem-interesse', 'sem-whatsapp'));

create or replace view public.agente_resumo with (security_invoker = on) as
select 1 as id,
  count(*) filter (where etapa = 'fila') as na_fila,
  count(*) filter (where etapa in ('enviada', 'lembrete')) as aguardando,
  count(*) filter (where etapa not in ('fila', 'enviada', 'lembrete', 'fechou', 'esperando-aprovacao', 'entregue',
                                       'sem-interesse', 'sem-whatsapp')) as em_conversa,
  count(*) filter (where etapa in ('fechou', 'esperando-aprovacao', 'entregue')) as fecharam,
  count(*) filter (where primeiro_contato > now() - interval '24 hours') as contatos_24h
from public.companies
where lead_id is not null;

update public.configuration set config = config || jsonb_build_object(
  'dealPipelineStatuses', '["fechou", "esperando-aprovacao", "entregue"]'::jsonb,
  'dealStages', '[
  {"value": "respondeu", "label": "Respondeu"},
  {"value": "analisando", "label": "Analisando"},
  {"value": "analisando-lembrete-1", "label": "1º lembrete da análise"},
  {"value": "analisando-lembrete-2", "label": "2º lembrete da análise"},
  {"value": "pediu-demo", "label": "Pediu a demonstração"},
  {"value": "demo-enviada", "label": "Demonstração enviada"},
  {"value": "demo-lembrete-1", "label": "1º lembrete da demonstração"},
  {"value": "demo-lembrete-2", "label": "2º lembrete da demonstração"},
  {"value": "proposta-enviada", "label": "Proposta enviada"},
  {"value": "proposta-lembrete-1", "label": "1º lembrete da proposta"},
  {"value": "proposta-lembrete-2", "label": "2º lembrete da proposta"},
  {"value": "analisando-sem-resposta", "label": "Estava analisando e não respondeu"},
  {"value": "demo-sem-resposta", "label": "Recebeu a demonstração e não respondeu"},
  {"value": "proposta-sem-resposta", "label": "Recebeu a proposta e não respondeu"},
  {"value": "vai-fechar", "label": "Vai fechar em data"},
  {"value": "interesse-futuro", "label": "Interesse futuro"},
  {"value": "fechou", "label": "Em produção"},
  {"value": "esperando-aprovacao", "label": "Esperando aprovação"},
  {"value": "entregue", "label": "Entregue"}
]'::jsonb)
where id = 1;

-- Clientes: o serviço, a mensalidade, o acompanhamento semanal e os dados do contrato.
alter table public.contacts
  add column if not exists servico text,
  add column if not exists valor_mensal numeric(10, 2),
  add column if not exists vencimento smallint check (vencimento between 1 and 31),
  add column if not exists link_aprovacao text,
  add column if not exists itens_semana text[] not null default '{}',
  add column if not exists contrato_token uuid not null default gen_random_uuid() unique,
  add column if not exists contrato_tipo text check (contrato_tipo in ('cpf', 'cnpj')),
  add column if not exists dados_contrato jsonb,
  add column if not exists contrato_em timestamptz;

create or replace view public.contacts_summary with (security_invoker = on) as
select co.id, co.first_name, co.last_name, co.gender, co.title, co.background, co.avatar, co.first_seen, co.last_seen,
  co.has_newsletter, co.status, co.tags, co.company_id, co.sales_id, co.linkedin_url, co.email_jsonb, co.phone_jsonb,
  jsonb_path_query_array(co.email_jsonb, '$[*]."email"')::text as email_fts,
  jsonb_path_query_array(co.phone_jsonb, '$[*]."number"')::text as phone_fts,
  c.name as company_name,
  count(distinct t.id) filter (where t.done_date is null) as nb_tasks,
  co.servico, co.valor_mensal, co.vencimento, co.link_aprovacao, co.itens_semana, co.contrato_token,
  co.contrato_tipo, co.dados_contrato, co.contrato_em
from public.contacts co
left join public.tasks t on co.id = t.contact_id
left join public.companies c on co.company_id = c.id
group by co.id, c.name;

insert into public.contacts (first_name, last_name, company_id, sales_id, phone_jsonb, email_jsonb, first_seen,
  last_seen, tags, has_newsletter)
select c.name, '', c.id, c.sales_id,
  case when nullif(trim(c.phone_number), '') is null then '[]'::jsonb
       else jsonb_build_array(jsonb_build_object('number', trim(c.phone_number), 'type', 'Work')) end,
  '[]'::jsonb, now(), now(), '{}', false
from public.companies c
where c.etapa in ('fechou', 'esperando-aprovacao', 'entregue')
  and not exists (select 1 from public.contacts co where co.company_id = c.id);

-- Uma linha por cliente e semana (segunda-feira): as caixinhas marcadas, o link e as anotações.
create table if not exists public.acompanhamentos (
  id bigint generated always as identity primary key,
  contact_id bigint not null references public.contacts (id) on delete cascade,
  semana date not null,
  feitos jsonb not null default '{}',
  link text,
  notas text,
  atualizado_em timestamptz not null default now(),
  unique (contact_id, semana)
);
alter table public.acompanhamentos enable row level security;
create policy "Acompanhamentos de quem entrou" on public.acompanhamentos for all to authenticated
  using (true) with check (true);
revoke all on public.acompanhamentos from anon;
grant select, insert, update, delete on public.acompanhamentos to authenticated;

-- CPF (11 dígitos) ou CNPJ (12 letras ou números e 2 dígitos, já no formato alfanumérico de 2026).
create or replace function agente.doc_valido(doc text, tipo text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  n text := upper(regexp_replace(coalesce(doc, ''), '[^0-9A-Za-z]', '', 'g'));
  s integer;
  dv integer;
begin
  if tipo = 'cpf' then
    if n !~ '^\d{11}$' or n ~ '^(\d)\1{10}$' then
      return false;
    end if;
    for l in 9..10 loop
      s := 0;
      for i in 1..l loop
        s := s + (ascii(substr(n, i, 1)) - 48) * (l + 2 - i);
      end loop;
      dv := (s * 10 % 11) % 10;
      if dv <> ascii(substr(n, l + 1, 1)) - 48 then
        return false;
      end if;
    end loop;
    return true;
  end if;
  if n !~ '^[0-9A-Z]{12}\d{2}$' or n ~ '^(.)\1{13}$' then
    return false;
  end if;
  for l in 12..13 loop
    s := 0;
    for i in 1..l loop
      s := s + (ascii(substr(n, i, 1)) - 48) * ((l - i) % 8 + 2);
    end loop;
    dv := case when s % 11 < 2 then 0 else 11 - s % 11 end;
    if dv <> ascii(substr(n, l + 1, 1)) - 48 then
      return false;
    end if;
  end loop;
  return true;
end
$$;

-- Formulário público dos dados do contrato: quem tem o link vê só o nome da empresa e se já preencheu.
create or replace function public.contrato_formulario(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'empresa', coalesce(c.name, nullif(trim(concat_ws(' ', co.first_name, co.last_name)), '')),
    'preenchido', co.contrato_em is not null)
  from public.contacts co
  left join public.companies c on c.id = co.company_id
  where co.contrato_token = p_token
$$;

create or replace function public.enviar_contrato(p_token uuid, p_tipo text, p_dados jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cliente public.contacts;
  campos text[];
  obrigatorios text[];
  limpo jsonb := '{}';
  v text;
begin
  select * into cliente from public.contacts where contrato_token = p_token;
  if cliente.id is null then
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
  update public.contacts set contrato_tipo = p_tipo, dados_contrato = limpo, contrato_em = now()
  where id = cliente.id;
  insert into public.contact_notes (contact_id, text, date, sales_id)
  values (cliente.id, 'Dados do contrato recebidos pelo formulário (' || upper(p_tipo) || ').', now(), cliente.sales_id);
end
$$;

revoke all on function public.contrato_formulario(uuid) from public;
revoke all on function public.enviar_contrato(uuid, text, jsonb) from public;
grant execute on function public.contrato_formulario(uuid) to anon, authenticated;
grant execute on function public.enviar_contrato(uuid, text, jsonb) to anon, authenticated;
revoke all on all functions in schema agente from public, anon, authenticated;
