-- Lembretes da demonstração e da proposta (10/12/2026). Sem resposta até as 13h do próximo dia útil
-- (segunda a sábado), o agente manda o 1º lembrete; depois o 2º; depois marca que não respondeu.
-- O CRM manda ao agente a etapa e a hora em que ela mudou (etapa, etapaEm); o agente devolve a etapa nova.

alter table public.companies drop constraint if exists companies_etapa_check;
alter table public.companies add constraint companies_etapa_check check (etapa in (
  'fila', 'enviada', 'lembrete', 'respondeu', 'pediu-demo',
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
  if new.etapa in ('fechou', 'sem-interesse', 'sem-whatsapp') and new.etapa is distinct from old.etapa then
    new.retomar_em := null;  -- encerrado: o agente não lembra mais da retomada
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
  if new.etapa in ('respondeu', 'pediu-demo', 'demo-enviada', 'demo-lembrete-1', 'demo-lembrete-2', 'demo-sem-resposta',
                   'proposta-enviada', 'proposta-lembrete-1', 'proposta-lembrete-2', 'proposta-sem-resposta',
                   'retomar', 'fechou') then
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

-- A etapa que o agente gravou (lembretes) vale quando combina com a situação dele; senão, a regra de antes.
create or replace function agente.aplicar_status(lote jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  perform set_config('agente.sincronizando', 'sim', true);
  with lido as (
    select c.id, x->'dados'->>'s' as s, nullif(x->'dados'->>'obs', '') as obs,
      agente.dia(x->'dados'->>'retornoEm') as retorno,
      agente.ts(x->'dados'->>'t1') as t1, agente.ts(x->'dados'->>'t2') as t2,
      case when agente.s_da_etapa(x->'dados'->>'etapa') = x->'dados'->>'s' then x->'dados'->>'etapa'
           when agente.s_da_etapa(c.etapa) is not distinct from x->'dados'->>'s' then c.etapa
           else coalesce(agente.etapa_do_s(x->'dados'->>'s', agente.dia(x->'dados'->>'retornoEm')), c.etapa) end as etapa
    from jsonb_array_elements(lote) x
    join public.companies c on c.lead_id = x->>'id'
    where c.enviar_agente is null
  )
  update public.companies c set
    agente_s = l.s, obs = l.obs, retomar_em = l.retorno, primeiro_contato = l.t1, segundo_contato = l.t2, etapa = l.etapa
  from lido l
  where c.id = l.id
    and (c.agente_s, c.obs, c.retomar_em, c.primeiro_contato, c.segundo_contato, c.etapa)
        is distinct from (l.s, l.obs, l.retorno, l.t1, l.t2, l.etapa);
  get diagnostics n = row_count;
  -- lead sem documento de situação no agente está na fila
  update public.companies set etapa = 'fila' where lead_id is not null and etapa is null and agente_s is null;
  return n;
end
$$;

create or replace view public.agente_resumo with (security_invoker = on) as
select 1 as id,
  count(*) filter (where etapa = 'fila') as na_fila,
  count(*) filter (where etapa in ('enviada', 'lembrete')) as aguardando,
  count(*) filter (where etapa in ('respondeu', 'pediu-demo', 'demo-enviada', 'demo-lembrete-1', 'demo-lembrete-2',
    'demo-sem-resposta', 'proposta-enviada', 'proposta-lembrete-1', 'proposta-lembrete-2', 'proposta-sem-resposta',
    'retomar')) as em_conversa,
  count(*) filter (where etapa = 'fechou') as fecharam,
  count(*) filter (where primeiro_contato > now() - interval '24 hours') as contatos_24h
from public.companies
where lead_id is not null;

-- Colunas do funil, na ordem da conversa.
update public.configuration set config = jsonb_set(config, '{dealStages}', '[
  {"value": "respondeu", "label": "Respondeu"},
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
