-- Mensagens do agente no CRM (pedido do Ton em 11/12/2026).
-- 1. O texto de cada lembrete aparece no lead e pode ser editado. O texto padrão vem do agente (lembrete1Padrao,
--    lembrete2Padrao), que é quem sabe tratar por você ou vocês e o tipo de abordagem. O editado vai como
--    lembrete1Texto e lembrete2Texto e vale só para a situação em que foi escrito.
-- 2. Mensagem programada: em qualquer situação, o Ton escolhe dia, hora, texto e arquivos (PDF da proposta, vídeo
--    da demonstração) e o agente envia. Enviada, o CRM limpa os campos e guarda a hora em agendada_enviada_em.

alter table public.companies
  add column if not exists lembrete1_texto text,
  add column if not exists lembrete2_texto text,
  add column if not exists lembrete1_padrao text,
  add column if not exists lembrete2_padrao text,
  add column if not exists agendada_em timestamptz,
  add column if not exists agendada_texto text,
  add column if not exists agendada_arquivos jsonb,
  add column if not exists agendada_enviada_em timestamptz;

-- Arquivos das mensagens programadas: pasta privada. O CRM manda ao agente um link assinado de 1 ano.
insert into storage.buckets (id, name, public, file_size_limit)
values ('mensagens', 'mensagens', false, 104857600)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists "mensagens: equipe le" on storage.objects;
drop policy if exists "mensagens: equipe envia" on storage.objects;
drop policy if exists "mensagens: equipe apaga" on storage.objects;
create policy "mensagens: equipe le" on storage.objects for select to authenticated using (bucket_id = 'mensagens');
create policy "mensagens: equipe envia" on storage.objects for insert to authenticated with check (bucket_id = 'mensagens');
create policy "mensagens: equipe apaga" on storage.objects for delete to authenticated using (bucket_id = 'mensagens');

create or replace function agente.marcar_envio() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  mud jsonb := '{}';
  escolheu1 boolean := new.lembrete1_em is distinct from old.lembrete1_em;
  escolheu2 boolean := new.lembrete2_em is distinct from old.lembrete2_em;
  editou1 boolean := new.lembrete1_texto is distinct from old.lembrete1_texto;
  editou2 boolean := new.lembrete2_texto is distinct from old.lembrete2_texto;
begin
  if new.lead_id is null or current_setting('agente.sincronizando', true) = 'sim' then
    return new;
  end if;
  if new.etapa is distinct from old.etapa then
    -- texto editado vale só para os lembretes da situação em que foi escrito
    if not editou1 then new.lembrete1_texto := null; end if;
    if not editou2 then new.lembrete2_texto := null; end if;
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
  if new.lembrete1_texto is distinct from old.lembrete1_texto then
    mud := mud || jsonb_build_object('lembrete1Texto', coalesce(new.lembrete1_texto, ''));
  end if;
  if new.lembrete2_texto is distinct from old.lembrete2_texto then
    mud := mud || jsonb_build_object('lembrete2Texto', coalesce(new.lembrete2_texto, ''));
  end if;
  if (new.agendada_em, new.agendada_texto, new.agendada_arquivos)
     is distinct from (old.agendada_em, old.agendada_texto, old.agendada_arquivos) then
    mud := mud || jsonb_build_object('agendadaEm', coalesce(agente.iso(new.agendada_em), ''),
      'agendadaTexto', coalesce(new.agendada_texto, ''), 'agendadaArquivos', coalesce(new.agendada_arquivos, '[]'));
  end if;
  if mud <> '{}' then
    new.enviar_agente := coalesce(old.enviar_agente, '{}') || mud;
  end if;
  return new;
end
$$;

drop trigger if exists agente_marcar_envio on public.companies;
create trigger agente_marcar_envio before update of etapa, obs, retomar_em, lembrete1_em, lembrete2_em,
  lembrete1_texto, lembrete2_texto, agendada_em, agendada_texto, agendada_arquivos
  on public.companies for each row execute function agente.marcar_envio();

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
        where k in ('s', 'etapa', 'etapaEm', 'obs', 'retornoEm', 'lembrete1Em', 'lembrete2Em', 'lembrete1Texto',
                    'lembrete2Texto', 'agendadaEm', 'agendadaTexto', 'agendadaArquivos') and jsonb_typeof(v) <> 'null')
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
           else coalesce(agente.etapa_do_s(x->'dados'->>'s', agente.dia(x->'dados'->>'retornoEm')), c.etapa) end as etapa,
      nullif(x->'dados'->>'lembrete1Texto', '') as texto1, nullif(x->'dados'->>'lembrete2Texto', '') as texto2,
      nullif(x->'dados'->>'lembrete1Padrao', '') as padrao1, nullif(x->'dados'->>'lembrete2Padrao', '') as padrao2,
      agente.ts(x->'dados'->>'agendadaEnviadaEm') as enviada,
      -- o agente enviou a mensagem programada que está no CRM: o CRM limpa e fica pronto para a próxima
      c.agendada_em is not null and agente.ts(x->'dados'->>'agendadaFeita') = c.agendada_em as feita
    from jsonb_array_elements(lote) x
    join public.companies c on c.lead_id = x->>'id'
    where c.enviar_agente is null
  )
  update public.companies c set
    agente_s = l.s, obs = l.obs, retomar_em = l.retorno, primeiro_contato = l.t1, segundo_contato = l.t2, etapa = l.etapa,
    lembrete1_texto = l.texto1, lembrete2_texto = l.texto2, lembrete1_padrao = l.padrao1, lembrete2_padrao = l.padrao2,
    agendada_enviada_em = coalesce(l.enviada, c.agendada_enviada_em),
    agendada_em = case when l.feita then null else c.agendada_em end,
    agendada_texto = case when l.feita then null else c.agendada_texto end,
    agendada_arquivos = case when l.feita then null else c.agendada_arquivos end
  from lido l
  where c.id = l.id
    and ((c.agente_s, c.obs, c.retomar_em, c.primeiro_contato, c.segundo_contato, c.etapa)
        is distinct from (l.s, l.obs, l.retorno, l.t1, l.t2, l.etapa)
      or (c.lembrete1_texto, c.lembrete2_texto, c.lembrete1_padrao, c.lembrete2_padrao)
        is distinct from (l.texto1, l.texto2, l.padrao1, l.padrao2)
      or c.agendada_enviada_em is distinct from coalesce(l.enviada, c.agendada_enviada_em) or l.feita);
  get diagnostics n = row_count;
  -- lead sem documento de situação no agente está na fila
  update public.companies set etapa = 'fila' where lead_id is not null and etapa is null and agente_s is null;
  return n;
end
$$;
