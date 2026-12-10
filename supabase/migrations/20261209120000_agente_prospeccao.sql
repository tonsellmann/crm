-- Ligação com o agente de prospecção, que grava num outro projeto do Supabase.
-- A empresa guarda a etapa do funil; o agente só conhece a situação "s" de cada lead.
-- A cada minuto, agente.sincronizar() envia ao agente o que mudou no CRM e traz o que o agente gravou.
-- O endereço e a chave do banco do agente ficam no cofre (vault): prospeccao_url e prospeccao_chave.

create extension if not exists pg_cron with schema pg_catalog;

create schema if not exists agente;
revoke all on schema agente from public, anon, authenticated;

alter table public.companies
  add column if not exists lead_id text unique,
  add column if not exists etapa text check (etapa in (
    'fila', 'enviada', 'lembrete', 'respondeu', 'pediu-demo', 'demo-enviada', 'demo-sem-resposta',
    'proposta-enviada', 'proposta-sem-resposta', 'retomar', 'fechou', 'sem-interesse', 'sem-whatsapp')),
  add column if not exists obs text,
  add column if not exists retomar_em date,
  add column if not exists agente_s text,
  add column if not exists primeiro_contato timestamptz,
  add column if not exists segundo_contato timestamptz,
  add column if not exists enviar_agente jsonb;

alter table public.deals add column if not exists do_agente boolean not null default false;

create or replace view public.companies_summary with (security_invoker = on) as
select c.id, c.created_at, c.name, c.sector, c.size, c.linkedin_url, c.website, c.phone_number, c.address,
  c.zipcode, c.city, c.state_abbr, c.sales_id, c.context_links, c.country, c.description, c.revenue,
  c.tax_identifier, c.logo,
  count(distinct d.id) as nb_deals,
  count(distinct co.id) as nb_contacts,
  c.lead_id, c.etapa, c.obs, c.retomar_em, c.agente_s, c.primeiro_contato, c.segundo_contato, c.enviar_agente
from public.companies c
left join public.deals d on c.id = d.company_id
left join public.contacts co on c.id = co.company_id
group by c.id;

-- Controle do agente (documento controle/envio no banco dele). Uma linha só.
create table if not exists public.agente_controle (
  id smallint primary key default 1 check (id = 1),
  ativo boolean,
  pausado boolean,
  motivo text,
  ultimo_ciclo timestamptz,
  lido_em timestamptz,
  erro text,
  enviar jsonb,
  cursor_status timestamptz not null default '-infinity',
  cursor_leads timestamptz not null default '-infinity'
);
insert into public.agente_controle (id) values (1) on conflict do nothing;
alter table public.agente_controle enable row level security;
create policy "Ver o controle do agente" on public.agente_controle for select to authenticated using (true);
create policy "Ligar e pausar o agente" on public.agente_controle for update to authenticated using (true) with check (true);
revoke all on public.agente_controle from anon, authenticated;
grant select on public.agente_controle to authenticated;
grant update (ativo, pausado, motivo) on public.agente_controle to authenticated;

create or replace view public.agente_resumo with (security_invoker = on) as
select 1 as id,
  count(*) filter (where etapa = 'fila') as na_fila,
  count(*) filter (where etapa in ('enviada', 'lembrete')) as aguardando,
  count(*) filter (where etapa in ('respondeu', 'pediu-demo', 'demo-enviada', 'demo-sem-resposta',
    'proposta-enviada', 'proposta-sem-resposta', 'retomar')) as em_conversa,
  count(*) filter (where etapa = 'fechou') as fecharam,
  count(*) filter (where primeiro_contato > now() - interval '24 hours') as contatos_24h
from public.companies
where lead_id is not null;
revoke all on public.agente_resumo from anon, authenticated;
grant select on public.agente_resumo to authenticated;

-- Etapa do CRM -> situação que o agente entende. Retomar vira "respondeu": o agente não responde e avisa o Ton.
create or replace function agente.s_da_etapa(etapa text) returns text
language sql immutable set search_path = '' as $$
  select case etapa
    when 'fila' then 'novo'
    when 'enviada' then 'enviado'
    when 'lembrete' then 'lembrete'
    when 'respondeu' then 'respondeu'
    when 'retomar' then 'respondeu'
    when 'fechou' then 'fechado'
    when 'sem-interesse' then 'sem-interesse'
    when 'sem-whatsapp' then 'sem-whatsapp'
    when 'pediu-demo' then 'interessado'
    when 'demo-enviada' then 'interessado'
    when 'demo-sem-resposta' then 'interessado'
    when 'proposta-enviada' then 'interessado'
    when 'proposta-sem-resposta' then 'interessado'
  end
$$;

-- Situação nova gravada pelo agente -> etapa padrão. Situação desconhecida não mexe na etapa.
create or replace function agente.etapa_do_s(s text, retorno date) returns text
language sql stable set search_path = '' as $$
  select case coalesce(s, 'novo')
    when 'novo' then 'fila'
    when 'enviado' then 'enviada'
    when 'lembrete' then 'lembrete'
    when 'respondeu' then case when retorno > (now() at time zone 'America/Bahia')::date then 'retomar' else 'respondeu' end
    when 'interessado' then 'pediu-demo'
    when 'fechado' then 'fechou'
    when 'sem-interesse' then 'sem-interesse'
    when 'sem-whatsapp' then 'sem-whatsapp'
  end
$$;

create or replace function agente.ts(t text) returns timestamptz
language plpgsql stable set search_path = '' as $$
begin
  return nullif(t, '')::timestamptz;
exception when others then
  return null;
end
$$;

create or replace function agente.dia(t text) returns date
language plpgsql stable set search_path = '' as $$
begin
  return nullif(left(t, 10), '')::date;
exception when others then
  return null;
end
$$;

create or replace function agente.iso(t timestamptz) returns text
language sql stable set search_path = '' as $$
  select to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

-- Mudança feita no CRM: guarda os campos para o próximo envio ao agente.
create or replace function agente.marcar_envio() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  mud jsonb := '{}';
begin
  if new.lead_id is null or current_setting('agente.sincronizando', true) = 'sim' then
    return new;
  end if;
  if new.etapa in ('fechou', 'sem-interesse', 'sem-whatsapp') and new.etapa is distinct from old.etapa then
    new.retomar_em := null;  -- encerrado: o agente não lembra mais da retomada
  end if;
  if new.etapa is distinct from old.etapa and new.etapa is not null then
    mud := mud || jsonb_build_object('s', agente.s_da_etapa(new.etapa));
  end if;
  if new.obs is distinct from old.obs then
    mud := mud || jsonb_build_object('obs', coalesce(new.obs, ''));
  end if;
  if new.retomar_em is distinct from old.retomar_em then
    mud := mud || jsonb_build_object('retornoEm', coalesce(new.retomar_em::text, ''));
  end if;
  if mud <> '{}' then
    new.enviar_agente := coalesce(old.enviar_agente, '{}') || mud;
  end if;
  return new;
end
$$;

create trigger agente_marcar_envio before update of etapa, obs, retomar_em on public.companies
  for each row execute function agente.marcar_envio();

-- Quem está em conversa tem um card no funil (negócio com do_agente). Quem sai do funil tem o card arquivado.
create or replace function agente.atualizar_funil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.etapa in ('respondeu', 'pediu-demo', 'demo-enviada', 'demo-sem-resposta', 'proposta-enviada',
                   'proposta-sem-resposta', 'retomar', 'fechou') then
    update public.deals set stage = new.etapa, archived_at = null, updated_at = now()
      where company_id = new.id and do_agente and (stage is distinct from new.etapa or archived_at is not null);
    if not exists (select 1 from public.deals where company_id = new.id and do_agente) then
      insert into public.deals (name, company_id, stage, sales_id, index, contact_ids, do_agente)
      values (new.name, new.id, new.etapa, new.sales_id, 0, '{}', true);
    end if;
  elsif tg_op = 'UPDATE' then
    update public.deals set archived_at = now() where company_id = new.id and do_agente and archived_at is null;
  end if;
  return null;
end
$$;

create trigger agente_atualizar_funil after insert or update of etapa on public.companies
  for each row execute function agente.atualizar_funil();

-- Arrastar o card no funil muda a etapa da empresa (e daí o agente).
create or replace function agente.etapa_do_funil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.do_agente and new.stage is distinct from old.stage then
    update public.companies set etapa = new.stage where id = new.company_id and etapa is distinct from new.stage;
  end if;
  return null;
end
$$;

create trigger agente_etapa_do_funil after update of stage on public.deals
  for each row execute function agente.etapa_do_funil();

create or replace function agente.marcar_controle() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  mud jsonb := '{}';
begin
  if current_setting('agente.sincronizando', true) = 'sim' then
    return new;
  end if;
  if new.ativo is distinct from old.ativo then
    mud := mud || jsonb_build_object('agenteAtivo', coalesce(new.ativo, false));
  end if;
  if new.pausado is distinct from old.pausado then
    mud := mud || jsonb_build_object('pausado', coalesce(new.pausado, false));
  end if;
  if new.motivo is distinct from old.motivo then
    mud := mud || jsonb_build_object('motivo', coalesce(new.motivo, ''));
  end if;
  if mud <> '{}' then
    new.enviar := coalesce(old.enviar, '{}') || mud;
  end if;
  return new;
end
$$;

create trigger agente_marcar_controle before update on public.agente_controle
  for each row execute function agente.marcar_controle();

-- Aplica no CRM as situações lidas do banco do agente (lista de {id, dados, atualizado_em}).
-- Empresa com mudança do CRM ainda não enviada fica como está: o envio vem antes.
create or replace function agente.aplicar_status(lote jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  perform set_config('agente.sincronizando', 'sim', true);
  with lido as (
    select c.id, c.etapa, x->'dados'->>'s' as s, nullif(x->'dados'->>'obs', '') as obs,
      agente.dia(x->'dados'->>'retornoEm') as retorno,
      agente.ts(x->'dados'->>'t1') as t1, agente.ts(x->'dados'->>'t2') as t2
    from jsonb_array_elements(lote) x
    join public.companies c on c.lead_id = x->>'id'
    where c.enviar_agente is null
  )
  update public.companies c set
    agente_s = l.s, obs = l.obs, retomar_em = l.retorno, primeiro_contato = l.t1, segundo_contato = l.t2,
    etapa = case when agente.s_da_etapa(l.etapa) is not distinct from l.s then l.etapa
                 else coalesce(agente.etapa_do_s(l.s, l.retorno), l.etapa) end
  from lido l
  where c.id = l.id
    and (c.agente_s, c.obs, c.retomar_em, c.primeiro_contato, c.segundo_contato)
        is distinct from (l.s, l.obs, l.retorno, l.t1, l.t2);
  get diagnostics n = row_count;
  -- lead sem documento de situação no agente está na fila
  update public.companies set etapa = 'fila' where lead_id is not null and etapa is null and agente_s is null;
  return n;
end
$$;

-- Leads novos do agente viram empresas (mesmo formato da importação).
create or replace function agente.aplicar_leads(lote jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  perform set_config('agente.sincronizando', 'sim', true);
  insert into public.companies (lead_id, name, sector, phone_number, website, address, city, country,
    context_links, description, logo, sales_id, etapa)
  select l.id, l.d->>'nome', nullif(trim(l.d->>'categoria'), ''), nullif(trim(l.d->>'telefone'), ''), l.site,
    nullif(trim(l.d->>'endereco'), ''), nullif(trim(l.d->>'cidade'), ''), 'Brasil',
    (select json_agg(u) from unnest(array[nullif(trim(l.d->>'maps'), ''), nullif(trim(l.d->>'instagram'), '')]) u
      where u is not null),
    concat_ws(E'\n\n',
      'WhatsApp: ' || nullif(trim(l.d->>'whats'), ''),
      'Google: nota ' || nullif(trim(l.d->>'nota'), '') || ' com ' || (l.d->>'avaliacoes') || ' avaliações',
      'Diagnóstico: ' || nullif(trim(l.d->>'diagnostico'), ''),
      'Necessidade: ' || nullif(trim(l.d->>'necessidade'), ''),
      'Gancho: ' || nullif(trim(l.d->>'gancho'), ''),
      'Oferta: ' || nullif(trim(l.d->>'oferta'), ''),
      'Abordagem: ' || nullif(trim(l.d->>'abordagem'), ''),
      'Cuidado: ' || nullif(trim(l.d->>'cuidado'), ''),
      'Mensagem: ' || nullif(trim(l.d->>'mensagem'), ''),
      'Mensagem 2: ' || nullif(trim(l.d->>'mensagem2'), ''),
      'ID na prospecção: ' || l.id),
    case when l.host is not null
      then jsonb_build_object('src', 'https://favicon.show/' || l.host, 'title', 'Company favicon')
      else 'null'::jsonb end,
    (select id from public.sales where administrator order by id limit 1),
    'fila'
  from (
    select x->>'id' as id, x->'dados' as d, nullif(trim(x->'dados'->>'site'), '') as site,
      (regexp_match(x->'dados'->>'site', '^(?:https?://)?(?:www\.)?([^:/?#\s]+)', 'i'))[1] as host
    from jsonb_array_elements(lote) x
  ) l
  where coalesce(trim(l.d->>'nome'), '') <> ''
  on conflict (lead_id) do nothing;
  get diagnostics n = row_count;
  if n > 0 then  -- setor novo entra na lista de filtros
    update public.configuration set config = jsonb_set(config, '{companySectors}', (
      select jsonb_agg(jsonb_build_object('value', s, 'label', s) order by s)
      from (select distinct sector s from public.companies where sector is not null) t))
    where id = 1;
  end if;
  return n;
end
$$;

create or replace function agente.aplicar_controle(dados jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('agente.sincronizando', 'sim', true);
  update public.agente_controle set
    ativo = case when enviar is null then (dados->>'agenteAtivo')::boolean else ativo end,
    pausado = case when enviar is null then (dados->>'pausado')::boolean else pausado end,
    motivo = case when enviar is null then nullif(dados->>'motivo', '') else motivo end,
    ultimo_ciclo = agente.ts(dados->>'rodadaDesde'),
    lido_em = now(),
    erro = null
  where id = 1;
end
$$;

create or replace function agente.pedir(metodo text, caminho text, corpo jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  url text;
  chave text;
  resp extensions.http_response;
begin
  select decrypted_secret into url from vault.decrypted_secrets where name = 'prospeccao_url';
  select decrypted_secret into chave from vault.decrypted_secrets where name = 'prospeccao_chave';
  if url is null or chave is null then
    raise exception 'Falta a chave do banco do agente no cofre do CRM';
  end if;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '20000');
  resp := extensions.http((metodo, rtrim(url, '/') || '/rest/v1/' || caminho,
    array[extensions.http_header('apikey', chave)], 'application/json', corpo::text)::extensions.http_request);
  if resp.status >= 300 then
    raise exception 'O banco do agente recusou o pedido % (HTTP %)', split_part(caminho, '?', 1), resp.status;
  end if;
  return nullif(resp.content, '')::jsonb;
end
$$;

create or replace function agente.sincronizar() returns text
language plpgsql security definer set search_path = '' as $$
declare
  ctl public.agente_controle;
  r record;
  lote jsonb;
  enviados integer := 0;
  lidos integer := 0;
  novos integer := 0;
  ultimo timestamptz;
begin
  if not pg_try_advisory_xact_lock(hashtext('agente.sincronizar')) then
    return 'outra sincronização em andamento';
  end if;
  select * into ctl from public.agente_controle where id = 1;

  -- 1. envia o que mudou no CRM (só os campos que o agente usa)
  for r in select id, lead_id, enviar_agente from public.companies where enviar_agente is not null and lead_id is not null loop
    perform agente.pedir('POST', 'rpc/mesclar_status', jsonb_build_object('p_id', r.lead_id, 'p_campos',
      (select coalesce(jsonb_object_agg(k, v), '{}') from jsonb_each(r.enviar_agente) e(k, v)
        where k in ('s', 'obs', 'retornoEm') and jsonb_typeof(v) <> 'null')
      || jsonb_build_object('tu', agente.iso(now()))));
    perform set_config('agente.sincronizando', 'sim', true);
    update public.companies set enviar_agente = null where id = r.id and enviar_agente = r.enviar_agente;
    enviados := enviados + 1;
  end loop;
  if ctl.enviar is not null then
    perform agente.pedir('POST', 'rpc/mesclar_controle', jsonb_build_object('p_id', 'envio', 'p_campos',
      (select coalesce(jsonb_object_agg(k, v), '{}') from jsonb_each(ctl.enviar) e(k, v)
        where k in ('agenteAtivo', 'pausado', 'motivo'))));
    perform set_config('agente.sincronizando', 'sim', true);
    update public.agente_controle set enviar = null where id = 1 and enviar = ctl.enviar;
  end if;

  -- 2. traz o controle, as situações e os leads novos
  lote := agente.pedir('GET', 'controle?select=dados&id=eq.envio');
  perform agente.aplicar_controle(coalesce(lote->0->'dados', '{}'));

  lote := agente.pedir('GET', 'status?select=id,dados,atualizado_em&order=atualizado_em&limit=1000'
    || case when ctl.cursor_status = '-infinity' then ''
            else '&atualizado_em=gte.' || agente.iso(ctl.cursor_status - interval '2 minutes') end);
  lidos := agente.aplicar_status(lote);
  update public.agente_controle set cursor_status = greatest(cursor_status,
    (select max(agente.ts(x->>'atualizado_em')) from jsonb_array_elements(lote) x)) where id = 1;

  -- o painel sobe os leads de 200 em 200, cada lote com a mesma hora: com a página cheia, o cursor
  -- para antes da última hora da página, para não pular o resto daquele lote
  lote := agente.pedir('GET', 'leads?select=id,dados,atualizado_em&order=atualizado_em&limit=500'
    || case when ctl.cursor_leads = '-infinity' then ''
            else '&atualizado_em=gt.' || agente.iso(ctl.cursor_leads) end);
  novos := agente.aplicar_leads(lote);
  select max(agente.ts(x->>'atualizado_em')) into ultimo from jsonb_array_elements(lote) x;
  if jsonb_array_length(lote) >= 500 then
    select max(agente.ts(x->>'atualizado_em')) into ultimo from jsonb_array_elements(lote) x
      where agente.ts(x->>'atualizado_em') < ultimo;
  end if;
  update public.agente_controle set cursor_leads = greatest(cursor_leads, ultimo) where id = 1;

  return format('enviados %s, situações %s, leads novos %s', enviados, lidos, novos);
exception when others then
  update public.agente_controle set erro = left(sqlerrm, 300) where id = 1;
  return 'erro: ' || sqlerrm;
end
$$;

revoke all on all functions in schema agente from public, anon, authenticated;

select cron.schedule('agente-sincronizar', '* * * * *', $$select agente.sincronizar()$$);
select cron.schedule('limpar-historico-cron', '17 4 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '3 days'$$);
