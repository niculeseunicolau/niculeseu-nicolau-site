# Directório de ferramentas, bases de dados e serviços — Pechoty

**Data de verificação:** 21 de Dezembro de 2026  
**Implementação:** Fase 41 — catálogo consultivo orientado por tarefas  
**Fonte de verdade do catálogo:** Cloudflare D1, tabela `platform_service_catalog`  
**Interface:** área existente `Sistema → Integrações`  
**Execução automática:** nenhuma

## 1. Objectivo e modelo de descoberta

O objectivo não é copiar um directório com milhares de entradas. É criar um inventário pequeno, pesquisável, verificável e adequado aos processos concretos da Pechoty: pesquisa, desenvolvimento, conhecimento, produção de conteúdo, CRM, dados, armazenamento e operação de agentes.

O padrão de descoberta segue o princípio *task-first*: a pessoa descreve o trabalho ("pesquisar concorrentes em Angola", "guardar originais de vídeo", "criar gráficos", "pesquisar a memória da empresa") e o catálogo apresenta opções, adequação, custo e estado real. A página actual do There's An AI For That inclui pesquisa, Tasks, Tools, Models, Open Source, MCP, Mini tools e outras categorias. Serve como fonte de descoberta e referência de UX, mas as listagens comerciais não certificam segurança, qualidade, API, preço ou acesso regional.

## 2. Limitações constatadas nos directórios fornecidos

### Start.me — Tools

URL: https://start.me/p/wMdQMQ/tools

A página foi lida. Identifica-se como um painel de recursos de OSINT (Open Source Intelligence) da Technisette e declara: "Last update: March 2023". Portanto, não é um inventário actualizado de ferramentas gerais de software nem um catálogo de integrações API. Entre as referências legíveis encontram-se CyberChef, ExifTool, Datawrapper e OSINT Framework, misturadas com utilitários, serviços comerciais, ligações históricas e recursos que não são apropriados para integrar directamente num produto empresarial.

**Decisão:** usar apenas referências seguras e relevantes como pistas para avaliação. Não importar a lista inteira, não activar ferramentas de recolha intrusiva, não usar serviços de fuga de dados, contas descartáveis, vigilância indevida ou acesso não autorizado.

### Start.me — Databases

URL: https://start.me/p/QRENnO/databases

A página devolveu o ecrã "Start.me has been updated" e informações de falha ao carregar os ficheiros da aplicação. O conteúdo dos blocos e a lista de bases de dados não ficaram acessíveis nesta verificação.

**Decisão:** esta página não foi usada como fonte de nomes, características ou preços de bases de dados. A selecção de tecnologias foi feita através da documentação oficial de cada fornecedor. A lista do Start.me deve ser reavaliada quando voltar a carregar.

### There's An AI For That

URL: https://theresanaiforthat.com/

A página foi lida. A navegação actual permite descobrir por pesquisa e tarefas, bem como explorar ferramentas, modelos, MCP, código aberto e categorias. O conteúdo muda frequentemente e inclui listagens patrocinadas/comerciais e planos mistos.

**Decisão:** adoptar o modelo de descoberta por tarefa, não replicar o directório nem importar automaticamente qualquer ferramenta. Cada candidato precisa de documentação oficial, política de dados, API e modelo de preço próprios.

## 3. Arquitectura de dados recomendada

Não adicionar uma segunda base relacional à produção actual.

| Componente | Responsabilidade | Decisão |
|---|---|---|
| Cloudflare D1 | Dados transaccionais, CRM, agentes, tarefas, permissões, aprovações, auditoria e catálogo | **Manter como fonte única de verdade operacional** |
| Backblaze B2 | Originais de imagens, áudio, vídeo e documentos, privados | **Manter como armazenamento primário de objectos** |
| Cloudinary | Transformação, optimização e distribuição de derivados autenticados | **Manter como camada de processamento; upload E2E ainda exige prova real** |
| Workers KV | Cache global e pequenas configurações não transaccionais | Candidato opcional; não substituir D1 |
| Durable Objects SQLite | Coordenação concorrente, WebSockets e estado por sala | Só adicionar quando existir requisito real de concorrência/realtime |
| Vectorize | Índice vectorial para pesquisa semântica | Não activar no objectivo de custo zero enquanto o plano/custo aplicável não estiver confirmado; a documentação actual indica requisito de plano pago |
| Neon Postgres | PostgreSQL independente para serviços futuros ou protótipos | Alternativa, não duplicação da D1 |
| Supabase Postgres | PostgreSQL com Auth, Storage e Functions | Não adoptar em paralelo: pausa projectos Free com baixa actividade e acrescenta uma segunda superfície operacional |
| MongoDB Atlas | Base de documentos NoSQL | Não adoptar sem requisito documental que justifique a nova tecnologia |

### Limites de referência consultados

- D1 Workers Free: 5 milhões de linhas lidas/dia, 100.000 linhas escritas/dia, 5 GB de armazenamento total e dez bases por conta. D1 não cobra capacidade de computação ociosa; o armazenamento acima do incluído pode ser cobrado. Fonte: https://developers.cloudflare.com/d1/platform/pricing/
- Workers Free: 100.000 pedidos/dia e 10 ms CPU por invocação. Os limites gratuitos fazem operações falhar quando são ultrapassados; não se deve mudar automaticamente para plano pago. Fonte: https://developers.cloudflare.com/workers/platform/limits/
- Workers KV Free: 100.000 leituras/dia, 1.000 escritas/dia e 1 GB. Exceder limites faz falhar operações. Fonte: https://developers.cloudflare.com/kv/platform/pricing/
- Durable Objects no Workers Free: apenas backend SQLite; inclui 100.000 pedidos/dia e 13.000 GB-s/dia. Exceder limites pode interromper operações. Fonte: https://developers.cloudflare.com/durable-objects/platform/pricing/
- Workers AI: 10.000 Neurons/dia no Workers Free; quando a quota é ultrapassada, operações adicionais falham no Free. Alguns modelos exigem plano pago. Fonte: https://developers.cloudflare.com/workers-ai/platform/pricing/
- Vectorize: preço por dimensões consultadas/armazenadas; não tratar como uma base gratuita ilimitada. Fonte: https://developers.cloudflare.com/vectorize/platform/pricing/
- Neon Free: 100 projectos, 100 CU-hours por projecto/mês, 1 GB por projecto e 5 GB de egress por projecto; compute escala para zero e o plano Free não tem SLA. Fonte: https://neon.com/docs/introduction/plans
- Supabase Free: 500 MB de base de dados, 1 GB de armazenamento de ficheiros e até dois projectos activos; projectos com baixa actividade durante sete dias podem ser pausados. Pro começa em $25/mês. Fonte: https://supabase.com/pricing
- MongoDB Atlas Free: cluster com 0,5 GB e restrições de região e funcionalidades. Fonte: https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/
- Cloudinary Free: 25 créditos mensais partilhados entre transformações, armazenamento e entrega; não confundir os créditos com uma quota separada para cada capacidade. Fonte: https://cloudinary.com/pricing
- Backblaze B2: preço público de referência começa em $6,95/TB/mês e inclui egress até 3x o armazenamento médio, sujeito à política do produto e à conta. Fonte: https://www.backblaze.com/cloud-storage/pricing

Os limites são referências documentais, não garantias da quota restante da conta Pechoty. As quotas do fornecedor, região, método de pagamento e plano efectivo devem ser novamente verificadas antes de qualquer activação.

## 4. Ferramentas seleccionadas

| Ferramenta | Tarefa principal | Adequação | Estado |
|---|---|---|---|
| GitHub | Código, pull requests e CI | Central | Repositório em uso |
| Cloudflare Workers / Pages | API e aplicação | Central | Em uso |
| Workers AI | Inferência no Worker | Útil | Binding publicado; falta chamada real `env.AI.run` comprovada |
| Gemini API | Texto, visão e áudio | Central | Configuração existente; teste autenticado deve sustentar o estado |
| Z.AI / GLM | Texto e visão | Central | Configuração existente; quota e chamadas devem ser verificadas |
| Notion API | Pesquisa de conhecimento autorizado | Útil | Rotas de integração existem; credencial e leitura real devem ser testadas |
| Exa | Pesquisa e recuperação web | Condicional | Candidato; confirmar quota e política API |
| There's An AI For That | Descoberta de ferramentas por tarefa | Útil | Fonte de descoberta, não fornecedor de execução |
| CyberChef | Transformação local de dados | Útil | Candidato open source |
| ExifTool | Metadados de multimédia | Útil | Candidato open source |
| Datawrapper | Gráficos e relatórios | Condicional | Candidato freemium; não publicar dados sensíveis |
| Canva | Peças e apresentações | Útil | Candidato assistido; integração API não certificada |
| Adobe Creative Cloud | Edição profissional | Condicional | Dependente de licença para muitas capacidades |
| Metricool | Calendário e análise social | Útil | Candidato; não está certificado no Worker |
| Ollama | Modelos locais | Condicional | Open source, mas exige hardware e operação local |
| OSINT Framework | Mapa de pesquisa em fontes abertas | Condicional | Índice de descoberta; validar cada ferramenta individualmente |

## 5. Bases de dados e serviços de dados

### Recomendados no estado actual

1. **Cloudflare D1:** registo relacional oficial. A migration 0041 apenas acrescenta a tabela do catálogo.
2. **Backblaze B2:** armazenamento privado dos originais. Preservar a separação entre o ficheiro original e os derivados.
3. **Cloudinary:** transformação e distribuição autenticada. Não substituir o B2 e não assumir sincronização bem-sucedida sem upload E2E observado.

### Adições condicionais, sem activação nesta fase

- **Workers KV:** cache de dados não críticos, preferências e respostas reutilizáveis. Não guardar CRM, decisões, aprovações, filas ou registos que exijam consistência transaccional.
- **Durable Objects SQLite:** salas ou sessões em tempo real com concorrência/coordenação que D1 e o Worker actual não resolvam adequadamente.
- **Neon:** quando um produto separado necessitar de PostgreSQL ou portabilidade/ecossistema Postgres. Não copiar os dados da Pechoty para uma segunda base.

### Não adoptar agora

- **Supabase:** duplicaria autenticação, base e storage, e a suspensão por baixa actividade do plano Free torna-o menos adequado como dependência central de produção.
- **MongoDB Atlas:** acrescentaria um modelo NoSQL sem necessidade demonstrada.
- **Vectorize:** só após um requisito real de RAG/vector search, medição de D1/FTS, previsão do volume de embeddings e confirmação do plano/custo.

## 6. Critérios obrigatórios de aprovação de ferramentas

Antes de qualquer integração executável, registar e verificar:

1. Problema e tarefa concreta resolvida; agente que consumiria a capacidade.
2. Documentação oficial e API pública suportada (não apenas uma página de marketing).
3. Autenticação, escopos mínimos e armazenamento de credenciais como Worker Secrets.
4. Plano, quota gratuita, limites, overage, facturação, método de pagamento e política de dados.
5. Disponibilidade regional e capacidade de utilização a partir de Angola.
6. Segurança, privacidade, direitos de utilização e retenção de dados.
7. Teste de leitura/escrita de baixo risco, observabilidade, tratamento de falhas e rollback.
8. Aprovação humana antes de pagamentos, mensagens externas, publicação, contratos ou compromissos.

O registo no directório nunca concede acesso. Ferramentas executáveis continuam sujeitas ao catálogo `agent_tool_catalog`, à allowlist `agent_tool_permissions` e à política de aprovação já existente.

## 7. Plano de construção e critérios de aceitação

| Etapa | Entrega | Critério de aceitação |
|---|---|---|
| 1 | Migration 0041 e catálogo D1 | Tabela independente, seed idempotente e nenhuma alteração às permissões dos agentes |
| 2 | Endpoint autenticado read-only | Apenas sessão válida com `integrations.read`; filtros preparados, limite de 100 registos |
| 3 | Interface task-first em Integrações | Pesquisa por tarefa, filtro por tipo, estado, preço, adequação e ligações oficiais |
| 4 | Testes runtime | Dados inválidos, filtros, injecção SQL, parsing de tags, ausência de binding |
| 5 | Deploy e verificação | Migration aplicada antes da publicação; CI verde; endpoint autenticado e UI real verificados |
| 6 | Próxima revisão operacional | Backfill de media, testes E2E dos fornecedores e integração de agentes apenas quando autorizado |

## 8. Limites desta entrega

- A página Databases do Start.me não apresentou o seu conteúdo durante a consulta; a lista não foi inventada.
- O catálogo foi preenchido manualmente com um conjunto curado, não importado integralmente de directórios externos.
- O catálogo não testa automaticamente fornecedores nem consulta quotas ao vivo.
- O registo `deployed_unverified` da ligação Cloudinary não prova um upload E2E.
- O registo `deployed_unverified` de Workers AI não prova uma chamada real `env.AI.run` em produção.
- Nenhuma ferramenta, base de dados ou credencial adicional foi activada por esta migration.

