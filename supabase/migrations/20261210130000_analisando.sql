-- Situação "Analisando" (10/12/2026): o lead respondeu que vai analisar e não deu data.
-- Para o agente é igual a "Respondeu": ele não responde e avisa o Ton quando o lead escrever.

alter table public.companies drop constraint if exists companies_etapa_check;
alter table public.companies add constraint companies_etapa_check check (etapa in (
  'fila', 'enviada', 'lembrete', 'respondeu', 'analisando', 'pediu-demo',
  'demo-enviada', 'demo-lembrete-1', 'demo-lembrete-2', 'demo-sem-resposta',
  'proposta-enviada', 'proposta-lembrete-1', 'proposta-lembrete-2', 'proposta-sem-resposta',
  'retomar', 'fechou', 'sem-interesse', 'sem-whatsapp'));

create or replace function agente.s_da_etapa(etapa text) returns text
language sql immutable set search_path = '' as $$
  select case etapa
    when 'fila' then 'novo'
    when 'enviada' then 'enviado'
    when 'lembrete' then 'lembrete'
    when 'respondeu' then 'respondeu'
    when 'analisando' then 'respondeu'
    when 'retomar' then 'respondeu'
    when 'fechou' then 'fechado'
    when 'sem-interesse' then 'sem-interesse'
    when 'sem-whatsapp' then 'sem-whatsapp'
    when 'pediu-demo' then 'interessado'
    when 'demo-enviada' then 'interessado'
    when 'demo-lembrete-1' then 'interessado'
    when 'demo-lembrete-2' then 'interessado'
    when 'demo-sem-resposta' then 'interessado'
    when 'proposta-enviada' then 'interessado'
    when 'proposta-lembrete-1' then 'interessado'
    when 'proposta-lembrete-2' then 'interessado'
    when 'proposta-sem-resposta' then 'interessado'
  end
$$;

create or replace function agente.marcar_envio() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  mud jsonb := '{}';
begin
  if new.lead_id is null or current_setting('agente.sincronizando', true) = 'sim' then
    return new;
  end if;
  -- encerrado ou analisando sem data: o agente não lembra mais da retomada
  if new.etapa in ('fechou', 'sem-interesse', 'sem-whatsapp', 'analisando') and new.etapa is distinct from old.etapa then
    new.retomar_em := null;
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
  if mud <> '{}' then
    new.enviar_agente := coalesce(old.enviar_agente, '{}') || mud;
  end if;
  return new;
end
$$;

create or replace function agente.atualizar_funil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.etapa in ('respondeu', 'analisando', 'pediu-demo', 'demo-enviada', 'demo-lembrete-1', 'demo-lembrete-2',
                   'demo-sem-resposta', 'proposta-enviada', 'proposta-lembrete-1', 'proposta-lembrete-2',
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

create or replace view public.agente_resumo with (security_invoker = on) as
select 1 as id,
  count(*) filter (where etapa = 'fila') as na_fila,
  count(*) filter (where etapa in ('enviada', 'lembrete')) as aguardando,
  count(*) filter (where etapa in ('respondeu', 'analisando', 'pediu-demo', 'demo-enviada', 'demo-lembrete-1',
    'demo-lembrete-2', 'demo-sem-resposta', 'proposta-enviada', 'proposta-lembrete-1', 'proposta-lembrete-2',
    'proposta-sem-resposta', 'retomar')) as em_conversa,
  count(*) filter (where etapa = 'fechou') as fecharam,
  count(*) filter (where primeiro_contato > now() - interval '24 hours') as contatos_24h
from public.companies
where lead_id is not null;

-- Coluna nova no funil, logo depois de "Respondeu".
update public.configuration set config = jsonb_set(config, '{dealStages}', '[
  {"value": "respondeu", "label": "Respondeu"},
  {"value": "analisando", "label": "Analisando"},
  {"value": "pediu-demo", "label": "Pediu a demonstração"},
  {"value": "demo-enviada", "label": "Demonstração enviada"},
  {"value": "demo-lembrete-1", "label": "1º lembrete da demonstração"},
  {"value": "demo-lembrete-2", "label": "2º lembrete da demonstração"},
  {"value": "demo-sem-resposta", "label": "Recebeu a demonstração e não respondeu"},
  {"value": "proposta-enviada", "label": "Proposta enviada"},
  {"value": "proposta-lembrete-1", "label": "1º lembrete da proposta"},
  {"value": "proposta-lembrete-2", "label": "2º lembrete da proposta"},
  {"value": "proposta-sem-resposta", "label": "Recebeu a proposta e não respondeu"},
  {"value": "retomar", "label": "Retomar em data"},
  {"value": "fechou", "label": "Fechou"}
]'::jsonb);
