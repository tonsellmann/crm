-- Datas dos lembretes escolhidas no CRM (10/12/2026).
-- Demonstração ou proposta enviada: o 1º lembrete vem preenchido com 13h do próximo dia útil e o 2º com
-- o dia útil seguinte ao 1º, na mesma hora; o Ton troca as duas. Mudou o 1º, o 2º acompanha.
-- Analisando: sem data não há lembrete; com data, o agente lembra como na demonstração e na proposta.
-- "Não respondeu" continua no dia útil seguinte ao 2º lembrete (o agente calcula).

alter table public.companies
  add column if not exists lembrete1_em timestamptz,
  add column if not exists lembrete2_em timestamptz;

alter table public.companies drop constraint if exists companies_etapa_check;
alter table public.companies add constraint companies_etapa_check check (etapa in (
  'fila', 'enviada', 'lembrete', 'respondeu',
  'analisando', 'analisando-lembrete-1', 'analisando-lembrete-2', 'analisando-sem-resposta', 'pediu-demo',
  'demo-enviada', 'demo-lembrete-1', 'demo-lembrete-2', 'demo-sem-resposta',
  'proposta-enviada', 'proposta-lembrete-1', 'proposta-lembrete-2', 'proposta-sem-resposta',
  'retomar', 'fechou', 'sem-interesse', 'sem-whatsapp'));

create or replace function agente.s_da_etapa(etapa text) returns text
language sql immutable set search_path = '' as $$
  select case
    when etapa = 'fila' then 'novo'
    when etapa = 'enviada' then 'enviado'
    when etapa = 'lembrete' then 'lembrete'
    when etapa in ('respondeu', 'retomar') or etapa like 'analisando%' then 'respondeu'
    when etapa = 'fechou' then 'fechado'
    when etapa in ('sem-interesse', 'sem-whatsapp') then etapa
    when etapa = 'pediu-demo' or etapa like 'demo-%' or etapa like 'proposta-%' then 'interessado'
  end
$$;

-- Mesmo horário no próximo dia útil (sábado conta, domingo não), na hora da Bahia.
create or replace function agente.dia_util_seguinte(t timestamptz, hora time) returns timestamptz
language sql stable set search_path = '' as $$
  select ((d + (extract(isodow from d) = 7)::int) + hora) at time zone 'America/Bahia'
  from (select (t at time zone 'America/Bahia')::date + 1 as d) x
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
    -- encerrado ou analisando sem data: o agente não lembra mais da retomada
    if new.etapa in ('fechou', 'sem-interesse', 'sem-whatsapp', 'analisando') then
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

drop trigger if exists agente_marcar_envio on public.companies;
create trigger agente_marcar_envio before update of etapa, obs, retomar_em, lembrete1_em, lembrete2_em
  on public.companies for each row execute function agente.marcar_envio();

create or replace function agente.atualizar_funil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.etapa not in ('fila', 'enviada', 'lembrete', 'sem-interesse', 'sem-whatsapp') then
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
  count(*) filter (where etapa not in ('fila', 'enviada', 'lembrete', 'fechou', 'sem-interesse', 'sem-whatsapp')) as em_conversa,
  count(*) filter (where etapa = 'fechou') as fecharam,
  count(*) filter (where primeiro_contato > now() - interval '24 hours') as contatos_24h
from public.companies
where lead_id is not null;

-- Todas as etapas da conversa; o funil agrupa os lembretes na coluna de cada assunto.
update public.configuration set config = jsonb_set(config, '{dealStages}', '[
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
  {"value": "retomar", "label": "Retomar em data"},
  {"value": "fechou", "label": "Fechou"}
]'::jsonb);
