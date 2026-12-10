-- A janela do lead lê a empresa pela companies_summary: as datas dos lembretes precisam estar nela.
create or replace view public.companies_summary with (security_invoker = on) as
select c.id, c.created_at, c.name, c.sector, c.size, c.linkedin_url, c.website, c.phone_number, c.address,
  c.zipcode, c.city, c.state_abbr, c.sales_id, c.context_links, c.country, c.description, c.revenue,
  c.tax_identifier, c.logo,
  count(distinct d.id) as nb_deals,
  count(distinct co.id) as nb_contacts,
  c.lead_id, c.etapa, c.obs, c.retomar_em, c.agente_s, c.primeiro_contato, c.segundo_contato, c.enviar_agente,
  c.lembrete1_em, c.lembrete2_em
from public.companies c
left join public.deals d on c.id = d.company_id
left join public.contacts co on c.id = co.company_id
group by c.id;
