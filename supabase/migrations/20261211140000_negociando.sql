-- Pedido do Ton em 10/12/2026, à noite: "Respondeu" vira "Aguardando resposta" (só conversa com pessoa que o agente
-- não classificou), entra "Negociando" (depois da proposta) e "Parou de responder" (conversa com pessoa que morreu,
-- na coluna "Não respondeu"). Nas duas novas o agente não escreve.

alter table public.companies drop constraint if exists companies_etapa_check;

create or replace function agente.s_da_etapa(etapa text) returns text
language sql immutable set search_path = '' as $$
  select case
    when etapa = 'fila' then 'novo'
    when etapa = 'enviada' then 'enviado'
    when etapa = 'lembrete' then 'lembrete'
    when etapa in ('respondeu', 'conversa-sem-resposta', 'vai-fechar', 'interesse-futuro') or etapa like 'analisando%' then 'respondeu'
    when etapa in ('fechou', 'esperando-aprovacao', 'entregue') then 'fechado'
    when etapa in ('sem-interesse', 'sem-whatsapp') then etapa
    when etapa in ('pediu-demo', 'negociando') or etapa like 'demo-%' or etapa like 'proposta-%' then 'interessado'
  end
$$;

alter table public.companies add constraint companies_etapa_check check (etapa in (
  'fila', 'enviada', 'lembrete', 'respondeu', 'conversa-sem-resposta',
  'analisando', 'analisando-lembrete-1', 'analisando-lembrete-2', 'analisando-sem-resposta', 'pediu-demo',
  'demo-enviada', 'demo-lembrete-1', 'demo-lembrete-2', 'demo-sem-resposta',
  'proposta-enviada', 'proposta-lembrete-1', 'proposta-lembrete-2', 'proposta-sem-resposta', 'negociando',
  'vai-fechar', 'interesse-futuro', 'fechou', 'esperando-aprovacao', 'entregue', 'sem-interesse', 'sem-whatsapp'));

update public.configuration set config = config || jsonb_build_object('dealStages', '[
  {"value": "conversa-sem-resposta", "label": "Parou de responder"},
  {"value": "analisando-sem-resposta", "label": "Estava analisando e não respondeu"},
  {"value": "demo-sem-resposta", "label": "Recebeu a demonstração e não respondeu"},
  {"value": "proposta-sem-resposta", "label": "Recebeu a proposta e não respondeu"},
  {"value": "interesse-futuro", "label": "Interesse futuro"},
  {"value": "respondeu", "label": "Aguardando resposta"},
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
  {"value": "negociando", "label": "Negociando"},
  {"value": "vai-fechar", "label": "Vai fechar em data"},
  {"value": "fechou", "label": "Em produção"},
  {"value": "esperando-aprovacao", "label": "Esperando aprovação"},
  {"value": "entregue", "label": "Entregue"}
]'::jsonb)
where id = 1;
