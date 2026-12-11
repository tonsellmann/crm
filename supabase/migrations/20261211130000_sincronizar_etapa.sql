-- 10/12/2026: a sincronização só levava ao agente s, obs e retornoEm. A etapa e as datas dos lembretes
-- escolhidas no CRM não chegavam, então os lembretes não saíam para quem o Ton movia no CRM e as listas
-- do WhatsApp usavam a situação velha. Agora vão todos os campos que o gatilho marcar_envio monta.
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
        where k in ('s', 'etapa', 'etapaEm', 'obs', 'retornoEm', 'lembrete1Em', 'lembrete2Em') and jsonb_typeof(v) <> 'null')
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
