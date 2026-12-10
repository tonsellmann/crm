-- O CRM leva o nome e o logo da OperaLume. A configuração do banco substitui a do código, então muda aqui também.
update public.configuration set config = config || jsonb_build_object(
  'title', 'OperaLume CRM',
  'darkModeLogo', '/crm/logos/logo_operalume_dark.svg',
  'lightModeLogo', '/crm/logos/logo_operalume_light.svg'
);
