# Cloudflare — preparação, ligação e publicação

**Ambiente:** Pechoty Entertainment · Worker niculeseu-company-api · D1 niculeseu-company-crm · Pages niculeseu-nicolau-site

## Princípio

O repositório é a fonte de código. A produção só é considerada actualizada depois de o Worker ser publicado, o Pages deployment terminar com sucesso, as migrações D1 necessárias estarem aplicadas e os endpoints de saúde serem verificados.

## Ordem de configuração

1. **D1:** confirmar o identificador da base, estado das migrações e integridade das tabelas. Não reaplicar ficheiros antigos nem criar bases duplicadas.
2. **Worker:** verificar bindings DB, AI e armazenamento; guardar API keys em Secrets; confirmar variáveis de quota e bloqueio de overage.
3. **Pages:** confirmar domínio, build e produção. A entrada pública é a landing page; o acesso da equipa encaminha para /admin.
4. **Métricas gratuitas:** no projecto Pages, abrir Metrics → Web Analytics e activar Cloudflare Web Analytics. O serviço tem opção gratuita e não exige colocar dados pessoais de visitantes no painel analítico.
5. **Armazenamento B2:** executar o teste específico de escrita, leitura e remoção no prefixo autorizado. Uma verificação de metadados isolada não comprova permissão de escrita.
6. **IA:** testar um modelo por vez no painel de integrações, guardar a evidência do resultado e confirmar limite gratuito, billing mode e overage bloqueado.
7. **Pesquisa:** testar Tavily e confirmar que a utilização permanece no plano gratuito.
8. **Integrações futuras:** Notion, WhatsApp Cloud API, Google Calendar, Google Maps, Meta, TikTok e YouTube exigem credenciais próprias, permissões e testes; não são activas apenas por aparecerem na lista.
9. **Ferramentas de criação:** não ligar ferramentas que exijam assinatura ou créditos pagos enquanto a regra de custo zero estiver em vigor.

## Controlo de custo

- Não activar billing pago, overage, planos de subscrição, saldos, créditos ou anúncios sem autorização expressa.
- OpenRouter deve permanecer em billing mode free, quota gratuita confirmada e overage pago bloqueado; a quota gratuita é limitada e sujeita a throttling.
- Workers AI só pode ser usado quando o plano, modelo, limites e bloqueio de overage estiverem verificados.
- Meta Ads Manager, Google Ads e TikTok Ads Manager permitem preparar e gerir contas, mas a entrega de anúncios consome orçamento de media. Sem orçamento, a Pechoty limita-se a planeamento e aquisição orgânica.

## Verificação de publicação

- Worker: /health deve responder status: ok, sem migrações pendentes.
- Pages: último deployment de produção deve ter estado success.
- D1: confirmar 0032_operational_retention_traffic_and_governance e a tabela retention_runs.
- Interface: testar site público, /admin, login, centro de comando, agente/departamento, integrações e página de tráfego.
- Não registar segredos nos relatórios.
