# Pechoty Entertainment — Arquitectura Técnica de Execução (Fase 3)

**Estado:** APROVADO PARA EXECUÇÃO LOCAL · FASE 3 EM CURSO (21-12-2026)
**Base aprovada:** Fase 1 concluída; Fase 2 aprovada pelo Fundador em 21-12-2026. A implementação decorre no working tree local da branch `main`.
**Âmbito:** arquitectura de runtime, dados, execução, segurança, modelos, integrações, observabilidade, recuperação e sequência de implementação.
**Limite de execução:** alterações locais aditivas e testes estão autorizados. Migrações em D1 de produção, alteração de Secrets/billing, activação de fornecedores, publicação externa e deploy permanecem bloqueados até validação integrada e aprovação específica.

---

## 1. Inventário técnico confirmado

### 1.1 Topologia actualmente existente

| Camada | Recurso confirmado | Função actual |
|---|---|---|
| Website e painel | Cloudflare Pages `niculeseu-nicolau-site` | Frontend estático e painel administrativo |
| Proxy | Pages Function `functions/api/[[path]].js` | Encaminha `/api/*` para o Worker |
| API e runtime | Worker `niculeseu-company-api` | Autenticação, CRM, IA Mãe, agentes e operações |
| Dados | D1 `niculeseu-company-crm` | Leads, agentes, tarefas, execuções, eventos e aprovações |
| Inferência | Binding Workers AI e configuração histórica de Gemini/Groq; estado actual é definido pelo registry central Gemini/Z.AI/OpenRouter | Encaminhamento de pedidos para modelos, sujeito a teste funcional |
| Código | `worker/index.js`, `wrangler.toml`, HTML/CSS/JS | Implementação actual |

O repositório é uma aplicação estática com Pages Functions e Worker separado. Não existe evidência de uma aplicação Node/Next.js ou de um processo de build frontend obrigatório. A configuração actual do Worker usa `worker/index.js`, D1 e o binding `AI`.

### 1.2 Estado observado na D1

Tabelas existentes:
- `leads`
- `agents`
- `tasks`
- `ai_conversations`
- `ai_messages`
- `automation_events`
- `admin_sessions`
- `task_runs`
- `operational_events`
- `department_messages`
- `knowledge_items`
- `human_approvals`

Snapshot histórico anterior, não revalidado nesta execução: foi reportada uma D1 com 12 agentes empresariais e sem tarefas/execuções. Esse snapshot não deve ser tratado como estado actual da produção. O roster aprovado é de exactamente 12 agentes empresariais e um `FOUNDER_ADVISOR` pessoal, separado. A consulta read-only de produção em 21-12-2026 confirmou que a D1 `niculeseu-company-crm` está registada até à migration `0042_openrouter_free_request_guard`; as migrations 0043–0046 existem no working tree e continuam pendentes em produção. A D1 contém 67 tabelas, 13 agentes activos (12 empresariais + `FOUNDER_ADVISOR`) e uma conta de Fundador activa com MFA habilitado. Não foi feita qualquer escrita.

### 1.3 Capacidades já existentes no Worker

Rotas identificadas:
- `/health`
- `/api/auth/login`, `/api/auth/session`, `/api/auth/logout`
- `/api/contact`
- `/api/admin/overview`
- `/api/admin/agents`
- `/api/admin/tasks` e execução individual
- `/api/admin/ai/chat`
- `/api/admin/orchestrate`
- `/api/admin/approvals`
- `/api/admin/department-messages`
- `/api/admin/events`
- `/api/admin/knowledge`
- `/api/admin/integrations` e `/api/admin/integrations/test`
- `/api/admin/integrations/notion/search` e `/api/admin/integrations/notion/pages/:id` (read-only)
- `/api/webhooks/whatsapp` (recepção assinada, sem outbound)
- `/api/admin/leads`

O endpoint de orquestração solicita um plano JSON, aplica os limites e controlos do Model Gateway e aguarda aprovação explícita antes de criar tarefas empresariais. O dispatcher e os schedules existem, mas a execução automática permanece condicionada por flags e políticas; o `FOUNDER_ADVISOR` é manual-only. Não classificar a plataforma como operação autónoma contínua enquanto os gates estiverem desactivados.

### 1.4 Limites e riscos identificados

1. O ciclo de tarefas já dispõe de estados, dependências, tentativas, retries, arquivo, verificação e revisão humana em migrations posteriores; a auditoria final deve testar os caminhos de concorrência e idempotência, não presumir que a presença de colunas garante comportamento correcto.
2. `task_runs` conserva evidência de execução; a reserva e o dispatch são implementados por leases e mecanismos específicos no runtime. A prova final exige testes concorrentes e recuperação após falha.
3. A matriz `agent_tool_permissions` e as verificações de permissões existem; o risco residual é confirmar que todas as rotas e ferramentas respeitam a mesma política, incluindo agentes pessoais.
4. Existem dois ficheiros históricos com prefixo `0003`; não inferir nem reaplicar a sequência antiga. A tabela `d1_migrations` e o inventário real devem ser consultados antes de qualquer aplicação em produção.
5. `/health` devolve estado técnico, migrations e blockers; a revisão final deve confirmar que não expõe dados pessoais, tokens, leads ou conteúdo de tarefas.
6. A API depende de Worker Secrets. A existência de referências no código/configuração não prova que cada Secret esteja definido ou funcional; não revelar nem alterar Secrets nesta fase.
7. O painel distingue configuração e teste, mas nenhuma inferência real foi feita nesta execução; não marcar fornecedor como operacional por presença de chave.
8. O estado actual de produção Worker/Pages/D1 não foi reconciliado nesta execução. Não inferir sucesso de deploy a partir de registos históricos.

## 2. Arquitectura-alvo

### 2.1 Princípio de continuidade

Manter a topologia actual:
1. Cloudflare Pages serve o website e o painel.
2. Pages Functions encaminha chamadas same-origin para a API.
3. Um único Worker mantém autenticação, API, orquestração e execução.
4. A D1 existente permanece a fonte operacional de verdade.
5. Fornecedores de IA são acedidos pelo Worker através de adaptadores server-side.

Não criar um segundo Worker de orquestração, uma segunda D1, um segundo CRM ou um backend paralelo. A separação lógica deve ser feita por módulos dentro do runtime existente até existir evidência de que a escala exige serviços separados.

### 2.2 Módulos lógicos do Worker

| Módulo | Responsabilidade |
|---|---|
| API Router | Validar método, rota, payload e autenticação |
| Identity & Session | Login, sessão, expiração, logout e autorização |
| Founder Control | Aprovações, limites e decisões reservadas |
| Agent Registry | Identidade, perfil, versão, capacidades e estado dos agentes |
| Orchestrator | Interpretar objectivos, construir plano e delegar tarefas |
| Task Manager | Ciclo de vida, dependências, atribuição e estado |
| Execution Engine | Reservar tarefa, executar modelo/ferramentas e registar resultado |
| Model Gateway | Seleccionar fornecedor, modelo, fallback e limites |
| Memory & Knowledge | Consultar e guardar conhecimento autorizado |
| Event & Audit | Registar eventos, correlação, decisões e falhas |
| Integration Adapters | Conectores externos isolados por contrato |
| Health & Diagnostics | Disponibilidade técnica sem expor dados internos |

Os módulos são limites de responsabilidade e não exigem ficheiros ou serviços separados na primeira implementação.

## 3. Arquitectura de dados — evolução sem duplicação

### 3.1 Regra principal

Reutilizar as tabelas existentes. Não criar tabelas alternativas para agentes, tarefas, execuções, aprovações, eventos ou conhecimento. Antes de cada alteração, comparar a migração proposta com o esquema real da D1.

### 3.2 Evolução prevista

| Recurso existente | Evolução necessária |
|---|---|
| `agents` | Perfil funcional aprovado, versão de instruções, capacidades, permissões, limites de concorrência e estado de ciclo de vida |
| `tasks` | Responsável explícito, revisor, prazo, fluxo/etapa, dependências, risco, entradas, critérios de aceitação, bloqueio, tentativas e evidência |
| `task_runs` | Número de tentativa, correlação, duração, resultado estruturado e metadados técnicos sem guardar segredos |
| `human_approvals` | Referência exacta ao objecto/versão/conteúdo que foi aprovado, validade e histórico de decisão |
| `operational_events` | Identificador de correlação, origem, severidade e referência à execução/tarefa |
| `department_messages` | Tipo de mensagem, finalidade, referência de versão e estado de entrega, se necessário |
| `knowledge_items` | Proveniência, versão, data da fonte, classificação e política de retenção |

Novas tabelas só serão justificadas quando representarem uma entidade distinta:
- `task_dependencies`: relação entre tarefas e dependências.
- `task_artifacts`: referências a entregáveis e versões, sem duplicar ficheiros.
- `agent_tool_permissions`: concessões explícitas de ferramentas por agente, com escopo e estado.
- `integration_registry`: metadados não secretos sobre fornecedor, estado, capacidades e último teste.

A criação destas tabelas é proposta, não autorizada nesta fase. A estrutura final será validada contra os dados e as consultas do painel antes de qualquer migração.

### 3.3 Migrações e integridade

- Preservar os quatro conjuntos de alterações já presentes na D1: inicial, AI Office, sessões administrativas e inteligência operacional.
- Não executar novamente os ficheiros antigos.
- Não renomear nem apagar os ficheiros históricos sem plano de compatibilidade.
- Resolver a colisão de prefixo `0003` no processo de migrações futuras; usar numeração única a partir de `0004`.
- Antes de migrar: exportação/backup, verificação de esquema, verificação de contagens, ensaio num ambiente isolado e plano de reversão.
- A primeira migração futura deve estabelecer um baseline explícito do esquema já existente. A estratégia concreta de ledger será fechada antes de produzir SQL executável.
- Migrações devem ser aditivas sempre que possível; alterações destrutivas exigem aprovação do Fundador e plano de recuperação.

## 4. Motor de tarefas e execução

### 4.1 Ciclo de vida

Estados de negócio:
`proposta → pronta → atribuída → em execução → em revisão → aguarda aprovação → concluída`

Estados de excepção:
`bloqueada`, `rejeitada`, `cancelada`, `falhou`.

A implementação deve manter compatibilidade com os estados legados (`pending`, `in_progress`, `completed`, `failed`, `cancelled`) durante a transição. A interface deve apresentar estados de negócio sem traduzir uma falha em sucesso.

### 4.2 Reserva e idempotência

O executor deve:
1. Validar que a tarefa está pronta e que o agente continua activo.
2. Confirmar que todas as dependências foram concluídas.
3. Reservar a tarefa atomicamente com identificador de execução e prazo de lease.
4. Impedir duas execuções concorrentes da mesma tarefa.
5. Registar cada tentativa em `task_runs`.
6. Renovar ou expirar o lease de forma controlada.
7. Guardar saída e evidência antes de mudar o estado final.
8. Libertar ou bloquear a tarefa quando ocorre falha.

Pedidos repetidos com o mesmo identificador de idempotência não podem criar duas execuções nem duplicar acções externas.

### 4.3 Retries e falhas

- Repetir automaticamente apenas falhas transitórias e operações internas idempotentes.
- Não repetir automaticamente publicações, contactos, pagamentos ou outras acções externas.
- Definir máximo de tentativas por tipo de tarefa e respeitar limites do fornecedor.
- Usar backoff progressivo e registar motivo, tentativa e próxima acção.
- Após esgotar tentativas, marcar como `falhou` ou `bloqueada` e escalar.
- Fallback de modelo não pode alterar silenciosamente o conteúdo, as permissões ou o nível de risco da tarefa.

### 4.4 Activação gradual

Primeiro: execução manual e controlada no painel, com os novos registos e controlos.
Depois: despacho interno de tarefas elegíveis, com limites de concorrência e supervisão.
Só posteriormente: agendamento e eventos automáticos, quando os testes de fiabilidade, custo e segurança estiverem aprovados.

Não introduzir Cloudflare Queues, Durable Objects ou outro serviço apenas por preferência tecnológica. A solução inicial deve usar o que já existe e adicionar componentes só quando uma necessidade comprovada o justificar.

## 5. IA Mãe, agentes e Model Gateway

### 5.1 Registo e reconciliação

- Roster empresarial fixo: `MOTHER`, `SCOUT`, `RESEARCH`, `ANALYST`, `MARKETING`, `CREATOR`, `SALES`, `SUPPORT`, `COMMUNITY`, `PRODUCER`, `OPERATIONS` e `ADMIN`.
- `FOUNDER_ADVISOR` é a instância pessoal adicional, isolada e manual-only.
- As especializações da Fase 2 são competências dentro destes agentes, não novas instâncias.
- Preservar IDs, atribuições históricas e histórico sempre que possível; corrigir provider legado no runtime sem apagar registos históricos.
- Não criar duplicados nem declarar um agente operacional apenas por estar `active` na D1.

### 5.2 Contrato de execução

Cada chamada deve receber:
- ID da tarefa e da execução.
- Perfil e versão do agente.
- Objectivo, contexto e instruções autorizadas.
- Fontes e memória permitidas.
- Ferramentas autorizadas para aquela tarefa.
- Critérios de aceitação e formato de saída.
- Nível de risco e necessidade de revisão/aprovação.

A saída deve conter resultado, fontes quando aplicável, limitações, artefactos, estado proposto e necessidade de escalonamento. O modelo não decide sozinho a autorização de uma acção sensível.

### 5.3 Adaptadores de modelos

| Fornecedor/integração | Situação no código local | Regra de execução |
|---|---|---|
| Gemini | Adaptador e catálogo presentes; quota/billing/overage não confirmados nesta execução | Gates `false/unknown`; não elegível até confirmação do Fundador |
| Z.AI | Adaptador e catálogo presentes; estado da credencial e quota não revalidado | Gates `false/unknown`; não elegível até confirmação |
| OpenRouter | Adaptador e guard de pedidos gratuitos presentes; conta e overage não confirmados | Bloqueado por defeito; não inferir gratuidade do sufixo `:free` |
| Groq | Retirado do runtime activo; referências antigas apenas em migrations e histórico | Não elegível; manter histórico por auditoria |
| Workers AI | Binding existe, mas plano/overage não confirmados | Desactivado e fora do fallback |
| Tavily | Adapter keyless documentado; acesso real não foi testado nesta execução | Apenas caminho keyless permitido; sem chave paga |
| Notion | Teste de identidade, pesquisa e leitura de páginas implementados em modo read-only | Não testado contra API real sem Secret; escrita proibida |
| WhatsApp Cloud API | Webhook de entrada assinado e fila de revisão implementados | Sem envio outbound; secrets, mapping e evento real ainda por configurar/testar |
| Backblaze B2 | Diagnóstico read-only, version inventory e write lock implementados | Escrita bloqueada até migration, atestação de uso e aprovação explícita |

O Model Gateway deve aplicar timeout, limites de saída, tratamento de erros, fallback explícito, registo de fornecedor/modelo e controlo de dados enviados. Não colocar chaves no frontend, D1, GitHub ou logs.

## 6. Aprovações e segurança

### 6.1 Autenticação e autorização

O runtime suporta contas individuais com palavra-passe derivada por PBKDF2 e MFA TOTP (ou código de recuperação de utilização única), e conserva uma via legada de token administrativo para transição. No código local, essa via está agora fechada por defeito (`FOUNDER_LEGACY_LOGIN_ENABLED=false` em produção e preview); o Fundador deve autenticar-se pela conta com MFA. A consulta read-only confirmou uma conta `founder` activa com MFA habilitado. O Worker de produção actualmente activo é a versão 323, anterior a esta alteração, e ainda não recebeu o novo gate; a correcção só produzirá efeito em produção após validação e publicação autorizada. `ADMIN_TOKEN` continua a ser utilizado como material de derivação da chave de cifragem MFA, não como bypass no código local. As sessões usam tokens aleatórios cujo hash é guardado em D1, cookie `HttpOnly`, `Secure`, `SameSite=Lax`, validade absoluta de 14 dias e expiração por inactividade após 7 dias.

Controlos implementados no código local: autenticação em rotas administrativas, permissões por acção/papel/recurso, MFA obrigatório para contas, rate limit de cinco tentativas falhadas por IP em 15 minutos, códigos de recuperação de utilização única, revogação e auditoria de sessões. A auditoria global de todas as rotas e a confirmação da conta MFA do Fundador em D1 de produção continuam pendentes; não alterar credenciais nesta etapa. Segredos permanecem exclusivamente nos Worker Secrets e CORS não substitui autenticação.

### 6.2 Portões de aprovação

A aprovação humana deve ser ligada a:
- Tipo exacto de acção.
- Entidade e identificador.
- Versão/hash do conteúdo ou proposta.
- Limites e condições autorizadas.
- Autor, decisor, data e decisão.

Se o conteúdo mudar depois da aprovação, a autorização deixa de cobrir a nova versão. O executor deve bloquear a acção e pedir nova aprovação.

### 6.3 Health e exposição pública

O endpoint público `/health` verifica D1, migrations, tabelas e gates, mas devolve apenas `{"status":"ok"}`, `{"status":"degraded"}` ou `{"status":"unavailable"}`. Não expõe checks internos, nomes de migrations/tabelas em falta, blockers, contagens, fornecedores ou mensagens de erro. Os detalhes de readiness ficam em `/api/admin/command-center`, protegido por sessão e permissões.

## 7. Integrações e limites de custo

- Cloudflare Pages, Workers e D1 permanecem a base.
- Gemini, Z.AI e OpenRouter só são activados após confirmação de credenciais, quotas, billing/overage e política de dados. Groq está retirado; Workers AI permanece bloqueado até confirmação do plano e overage.
- Ollama é opcional e só funciona quando houver um executor local seguro e disponível.
- Notion tem adaptador read-only para pesquisa e conteúdo de páginas, mas não foi validado contra workspace real; não sincroniza nem escreve.
- WhatsApp tem webhook inbound assinado e revisão humana; não existe envio outbound e a integração não deve ser apresentada como activa sem secrets, mapping e evento real testado.
- Não contratar planos, activar funcionalidades pagas, criar serviços com custo ou exceder quotas sem aprovação expressa.
- Cada integração deve ter estado: não configurada, configurada, testada, activa, degradada ou suspensa. Configurada não significa testada.

## 8. Observabilidade, auditoria e desempenho

Cada execução deve produzir:
- ID de correlação e ID de tarefa.
- Agente e versão de perfil.
- Fornecedor e modelo usados.
- Início, fim, duração e tentativas.
- Resultado e estado final.
- Erro normalizado e etapa em que ocorreu.
- Aprovação/revisão associada.
- Consumo/limites quando o fornecedor disponibilizar dados fiáveis.

Painel deve separar:
- Estado de build/deploy.
- Disponibilidade do Worker.
- Saúde da D1.
- Disponibilidade de cada fornecedor.
- Tarefas e execuções reais.
- Eventos e aprovações.
- Indicadores de negócio.

Não apresentar contadores simulados nem inferir actividade a partir de agentes activos. Métricas sem fonte devem ser assinaladas como indisponíveis.

## 9. Sequência de implementação da Fase 3

| Etapa | Estado local actual | Pendência/critério de saída |
|---|---|---|
| 3A — Baseline | Inventário local e commit base registados; roster de 12+1 confirmado por teste | Backup e reconciliação de produção Worker/Pages/D1 ainda pendentes |
| 3B — Dados | Migrations 0043–0046 ensaiadas duas vezes em SQLite isolado; preflight read-only da D1 sem colisões WhatsApp | Backup, plano de rollback e autorização continuam obrigatórios antes de aplicar em produção |
| 3C — Segurança | MFA/sessões, permissões por acção, aprovação humana, isolamento do `FOUNDER_ADVISOR` e bloqueio fail-closed de rotas administrativas desconhecidas; suite global local aprovada | Testes end-to-end com contas reais e reconciliação do Worker activo continuam pendentes |
| 3D — Execução | Dispatch, dependências, retries, idempotência, leases B2 e verificação humana; testes locais de concorrência e falha aprovados | Prova de recuperação no Worker activo e ensaio de carga controlado ainda pendentes |
| 3E — Orquestração | IA Mãe, perfis e pipelines reutilizáveis integrados | Sem inferência real enquanto nenhum provider passar os gates de custo |
| 3F — Modelos | Catálogo Gemini/Z.AI/OpenRouter; OpenRouter também bloqueado com `billing_mode=unknown`; Groq retirado; Workers AI desactivado | Confirmação externa de quota/billing/overage e testes reais continuam pendentes |
| 3G — Memória | Conhecimento institucional/departamental e isolamento pessoal; Notion read-only implementado | Validar scopes e Notion real quando credencial e páginas forem autorizadas |
| 3H — Automação | Dispatcher e schedules existem; execução automática desactivada por política | Só activar após validação global, quotas e autorização específica |

As etapas são executadas sequencialmente no working tree local. A bateria global foi executada no checkpoint de 21-12-2026 e passou; a certificação final continua dependente dos gates externos e de produção descritos na secção 14. Não executar migrations em produção, alterar Secrets/billing ou fazer deploy sem autorização específica.

## 10. Testes de aceitação obrigatórios

1. Build do Worker termina com `build_outcome=success` e versão activa confirmada.
2. `/health` confirma disponibilidade sem revelar dados internos.
3. Login, sessão, expiração e logout funcionam; rotas administrativas sem sessão são recusadas.
4. Utilizador/agente sem permissão não consegue executar ferramentas ou acções reservadas.
5. Tarefa não pode ser executada duas vezes em simultâneo.
6. Falha do modelo fica registada e não é apresentada como conclusão.
7. Retry não duplica tarefas, mensagens nem efeitos externos.
8. Dependências bloqueiam a execução até serem satisfeitas.
9. Revisor independente pode rejeitar e devolver o trabalho.
10. Aprovação só autoriza a versão exacta analisada.
11. Alteração posterior à aprovação exige nova decisão.
12. Eventos, execuções, resultados e artefactos são rastreáveis.
13. Dados e histórico existentes permanecem intactos após migração.
14. Nenhuma publicação, pagamento, contrato ou contacto em massa ocorre sem aprovação humana.
15. A operação respeita quotas e não introduz custos não autorizados.

## 11. Limites de produção e critérios de passagem

Continuam bloqueados até validação integrada e autorização específica:
- Aplicar migrations em D1 de produção ou alterar dados de produção.
- Alterar Worker Secrets, tokens, permissões de conta ou billing.
- Activar fornecedores que não tenham quota gratuita e overage confirmados.
- Activar automações externas, publicar, contactar clientes, pagar ou assumir compromissos.
- Fazer deploy do Worker ou Pages.

A passagem da Fase 3 exige: inventário local e produção reconciliados; 12 agentes empresariais + `FOUNDER_ADVISOR` isolado; permissões e aprovações testadas; CRM, Webchat, Notion, WhatsApp e B2 com estados reais; gates de custo fail-closed; suite Node/Python e sintaxe aprovadas; migrations aditivas documentadas; plano de rollback; auditoria final sem blockers críticos.

## 12. Estado de execução actualizado — 21-12-2026

- Repositório autorizado: `pechoty-main`, branch `main`, commit base local `cb29bad0b6a76cae4f92773402539fffdaec6e30`.
- Working tree preservado com alterações locais em Worker, UI, migrations, testes e documentação; ainda não foi criado commit nesta execução.
- Migrations 0043, 0044, 0045 e 0046 existem localmente; não aplicadas em D1 de produção nesta execução.
- `/health` inclui a cadeia até 0046, exige as migrations 0031/0033/0034 e verifica a composição 12+1 do roster e a tabela `b2_storage_write_locks` para a Fase 45. A resposta pública foi reduzida a um estado mínimo; os detalhes ficam no Command Center autenticado.
- Notion tem teste de identidade, pesquisa e leitura paginada de páginas; escrita não implementada. Não houve chamada real porque a credencial e partilha de páginas não foram verificadas.
- WhatsApp implementa recepção assinada e revisão humana; não envia mensagens e não está certificado por evento real.
- B2 está em modo diagnóstico read-only; escrita e limpeza multipart permanecem bloqueadas por defeito.
- CRM usa serviço comum de criação/deduplicação com janela de retenção de 30 dias e preservação de consentimento. Não houve contacto externo.
- Gemini, Z.AI e OpenRouter permanecem sem elegibilidade de execução confirmada; as flags versionadas de quota/billing/overage estão fechadas. Groq foi retirado e Workers AI permanece desactivado.
- `FOUNDER_ADVISOR` está separado do roster empresarial e sem execução automática; automações empresariais continuam condicionadas por política.
- Correcção adicional de autorização: a eliminação de documentos exige `tasks.archive` (não apenas `tasks.read`) e a rota é limitada a um ID de documento válido.
- Correcção adicional de auditoria: o helper de segurança preserva `operator`/`auditor` como tipo de actor quando handlers legados enviam o rótulo `founder`, mantendo o papel autenticado no registo.
- O harness de validação da Fase 6 foi alinhado com `profile_revision:3` e importa o contrato comercial realmente usado pelo prompt dos agentes; os dois testes afectados passaram.
- Testes focados nesta execução: 23 testes Python de roster, MFA, WhatsApp, B2, FOUNDER_ADVISOR, Notion e CRM passaram; 32 testes Node passaram; 8 testes Python de Fase 2/3 passaram após as correcções; 2 testes de validação da Fase 6 passaram após corrigir o harness; mais 35 testes Python de dispatch, verificação independente, health, workflows especializados e CRM e 40 testes Node de orquestração, automação e formação comercial passaram. Existem repetições entre grupos; os números não representam contagem de casos únicos. Isto não substitui a suite global.
- Neste checkpoint intermédio, a validação global ainda não tinha sido executada; o resultado posterior está registado na secção 14. A Fase 3 permanece EM CURSO, não certificada.


## 13. Snapshot read-only de produção — 21-12-2026

### Cloudflare e versões activas

- Pages `niculeseu-nicolau-site`: branch de produção `main`; deployment canónico de produção em estado `success`, associado ao commit `cb29bad0b6a76cae4f92773402539fffdaec6e30`. O último registo preview estava `skipped` porque os preview deployments estão desactivados.
- Worker `niculeseu-company-api`: versão 323 (`9856fd15-ce6a-4a74-b021-e6badcbfa97a`) com 100% do tráfego, deployment criado em 21-12-2026 às 10:13 UTC. O binding D1 aponta para `niculeseu-company-crm`; existe também o binding `AI`. O Worker mantém cron `*/5 * * * *`.
- D1 `niculeseu-company-crm`: UUID `fb7a2b4b-5b92-4d2c-8eb5-4b2f875bfa77`; 67 tabelas observadas. Última migration registada: `0042_openrouter_free_request_guard`.

### Segurança e automação

- A D1 tem exactamente 12 agentes empresariais e um `FOUNDER_ADVISOR`, todos `active`; a conta de Fundador está `active` e `mfa_enabled=1`. Nenhum email ou identificador de conta foi incluído no inventário.
- Os dois schedules registados (`daily_founder_briefing` e `daily_idea_to_copy`) estão desactivados na D1. O Worker activo também tem `AGENT_AUTOMATIONS_ENABLED=false`, `AGENT_AUTO_RECOVERY_ENABLED=false` e `AGENT_SCHEDULER_EXECUTION_ENABLED=false`; o cron de cinco minutos continua configurado, mas não existem schedules habilitados no snapshot.
- A política de MFA da própria conta Cloudflare não está marcada como obrigatória (`enforce_twofactor=false`); isto é distinto do MFA da conta de Fundador na aplicação, que está habilitado. Não foi alterada a política Cloudflare.

### Backlog e fornecedores

- A D1 apresenta 29 tarefas `pending`, 28 `failed` e 10 `completed`. As tarefas pendentes mais antigas remontam a 13-12-2026; a maioria das falhas está associada a `MOTHER`, com falhas também em `PRODUCER`, `RESEARCH`, `SCOUT` e `FOUNDER_ADVISOR`. O backlog não foi alterado nem arquivado.
- Os registos `task_runs` contêm falhas de Gemini 3.8 Flash, Gemini 3.5 Flash-Lite, Gemini 4 Hydrogen e uma referência histórica Groq. A classificação sanitizada identificou falhas de quota/rate limit, erros de modelo/pedido e timeouts; OpenRouter Standard e Z.AI Standard também registaram 429.
- A configuração do Worker activo ainda declara `GEMINI_FREE_QUOTA_CONFIRMED=true`, `GEMINI_PAID_OVERAGE_DISABLED=true`, `ZAI_FREE_QUOTA_CONFIRMED=true`, `ZAI_PAID_OVERAGE_DISABLED=true`, OpenRouter Free no `OPENROUTER_POLICY_JSON` e `INDEPENDENT_VERIFIER_ENABLED=true` com limite diário 10. Estes são valores de configuração/atestações do Worker, não prova independente do plano, saldo ou overage real das contas dos fornecedores. A versão local fecha estes gates (`false/unknown`, verificador desactivado e limite zero), mas a configuração local ainda não está em produção.
- Workers AI está com billing `unknown` e quota/overage não confirmados; Tavily tem quota gratuita e overage não confirmados; geração de imagem Nano Banana está desactivada. Notion tem Secrets `NOTION_API_KEY` e `NOTION_ID` configurados, mas a validade da credencial e a partilha de páginas não foram testadas. Os Secrets `WHATSAPP_VERIFY_TOKEN` e `WHATSAPP_APP_SECRET` não constam da versão activa, pelo que o webhook inbound não está activável em produção. B2 tem chave e bucket configurados, mas a atestação `B2_STORAGE_USAGE_VERIFIED` não consta da versão activa; a escrita deve continuar bloqueada.
- A configuração local fecha Gemini/Z.AI/OpenRouter e o verificador independente por defeito; essa configuração ainda não está na versão de produção. A migration 0043–0046 e o novo gate MFA também não estão publicados. `FOUNDER_LEGACY_LOGIN_ENABLED` não consta da versão activa, pelo que o bypass legado continua presente no Worker de produção até à publicação validada. A política da conta Cloudflare também não exige 2FA (`enforce_twofactor=false`), embora a conta Founder da aplicação esteja com MFA activo.

### Verificações focadas nesta continuação

- Python: 50 testes aprovados nos contratos de roster, autenticação/MFA, providers, health/readiness, Founder Advisor, WhatsApp, Notion e CRM.
- Node: 94 testes aprovados nos contratos de automação, CRM, conhecimento, armazenamento multimédia, routing de providers, Notion, Webchat e WhatsApp.
- `node --check worker/index.js`, `node --check app.js`, sintaxe dos scripts inline de `admin.html`, parsing TOML e `git diff --check` passaram.
- A bateria global `scripts/final-validation.sh` não foi executada; fica reservada para o encerramento integral da Fase 3.

### Limite da reconciliação

Esta secção resulta de leituras Cloudflare API e SELECT/PRAGMA D1 em 21-12-2026. Não foram executados INSERT, UPDATE, DELETE, DDL, alteração de Secrets, alteração de billing, migrações, deploy ou chamadas de inferência. A passagem da Fase 3 continua bloqueada até tratar o backlog, validar a matriz de fornecedores e aplicar migrations apenas após backup, aprovação e plano de rollback.

## 14. Auditoria integrada e preflight de migrations — 21-12-2026, 22:48 (UTC+1)

### 14.1 Correcções locais desta continuação

- O `OPENROUTER_POLICY_JSON` de produção e preview passou para `billing_mode=unknown`, com `free_quota_confirmed=false`, `paid_overage_disabled=false`, confirmação de modelos e ZDR fechadas. A existência de um modelo com sufixo `:free` não é prova de que a conta esteja num plano gratuito nem de que o overage esteja desactivado. O provider fica bloqueado até haver evidência verificável e autorização do Fundador.
- As atestações de quota gratuita e bloqueio de overage de Gemini e Z.AI foram preservadas tal como estão configuradas em produção e confirmadas pelo utilizador; o ambiente preview continua bloqueado. Isto regista uma atestação de configuração, não uma auditoria independente dos painéis de facturação dos fornecedores. OpenRouter ficou explicitamente bloqueado em produção e preview porque a conta não tem elegibilidade gratuita comprovada e os últimos testes registaram HTTP 429.
- Os testes de contrato foram alinhados com o runtime actual: capacidades de ferramentas, consulta de métricas com isolamento por agente, auditoria de aprovações, estado read-only do diagnóstico B2, consentimento/retention no serviço CRM e dados reais apresentados pelo Command Center. Não foi removido nenhum controlo de runtime para fazer os testes passar.
- Foi acrescentado um teste de segurança para garantir que uma rota administrativa ou método não registado é recusado por omissão (`403`) e registado como `route_not_registered`.
- Foi criado `tests/test_phase43_46_migration_integrity.py`: aplica e reaplica as migrations 0043–0046 em SQLite isolado e valida roster/permissões, unicidade por workspace de threads WhatsApp, exclusividade do lock B2 e desactivação do schedule pessoal sem apagar histórico.
- `scripts/final-validation.sh` passou a executar a suite Python com `PYTHONDONTWRITEBYTECODE=1`, evitando gerar bytecode durante a validação.

### 14.2 Verificação read-only da D1 de produção

Consultas read-only na D1 `niculeseu-company-crm` confirmaram:
- Nenhuma migration 0043, 0044, 0045 ou 0046 consta ainda do ledger de produção; todas continuam pendentes.
- Não existem duplicados de `external_thread_id` no canal WhatsApp por workspace. O índice único parcial proposto na 0044 não encontra colisões no snapshot consultado.
- O schedule `daily_founder_briefing` do `FOUNDER_ADVISOR` já está `enabled=0`; a 0046 preservará o registo e não precisa de eliminar histórico.
- O catálogo de `audio.synthesize` já contém uma única entrada activa de risco baixo e a única permissão activa observada pertence ao agente `PRODUCER`. A 0043 reconcilia a descrição/schema e mantém a exclusividade do produtor; não amplia o roster.
- A tabela `b2_storage_write_locks` ainda não existe na D1, como esperado antes da 0045.
- Todas as consultas de produção desta etapa foram SELECT/read-only; `rows_written=0`. Nenhuma migration ou alteração de dados foi aplicada.

### 14.3 Validação integrada local

Execução de `bash scripts/final-validation.sh` concluída com exit code 0:
- 276 testes Node: 276 aprovados, 0 falhas.
- 325 testes Python: 325 aprovados, 0 falhas.
- Sintaxe de todos os módulos `worker/*.js`, `app.js` e JavaScript inline de `admin.html`: aprovada.
- `wrangler.toml` parseado em produção e preview; shell script validado com `bash -n`.
- Compilação sintáctica dos ficheiros de teste Python e `git diff --check`: aprovados.
- As migrations 0043–0046 foram aplicadas duas vezes em SQLite isolado, sem perda dos registos de teste e sem duplicação do ledger.

### 14.4 Limites que impedem a certificação da Fase 3

A Fase 3 continua EM CURSO. A validação local completa não prova, por si só, o estado do Worker em produção nem autoriza a publicação. Permanecem pendentes: backup/exportação e plano de rollback da D1; aprovação específica para aplicar migrations 0043–0046; reconciliação actual da versão Worker/Pages; confirmação documental das quotas, billing e overage dos fornecedores; teste real autorizado de Notion/WhatsApp; atestação completa de uso B2 e ensaio de escrita controlado; prova end-to-end de recuperação e observabilidade no Worker activo.

**Não houve commit, deploy, escrita na D1, alteração de Secrets, activação de fornecedores ou alteração de billing nesta continuação.**


## 15. Certificação local e estado de publicação — 22-12-2026

### 15.1 Validação reproduzível

A execução de `bash scripts/final-validation.sh` terminou com exit code 0 em 22-12-2026:
- 276 testes Node aprovados, 0 falhas.
- 325 testes Python aprovados, 0 falhas.
- Sintaxe de todos os módulos `worker/*.js`, `app.js` e JavaScript inline de `index.html` e `admin.html`: aprovada.
- `wrangler.toml` parseado com as secções de produção e preview; `bash -n scripts/final-validation.sh`, compilação sintáctica dos testes Python e `git diff --check`: aprovados.
- `wrangler deploy --dry-run` concluiu com exit code 0 e gerou o bundle do Worker. Isto valida o empacotamento local, não representa upload nem deployment.

### 15.2 Reconciliação de configuração

- A configuração local mantém as atestações expressas pelo Fundador para Gemini e Z.AI em produção (billing Free e overage desactivado); os valores de preview permanecem bloqueados. Estas atestações de configuração não substituem a verificação independente dos painéis de facturação.
- OpenRouter permanece bloqueado em produção e preview: plano Free e overage não estão documentalmente confirmados e os registos de teste anteriores indicam HTTP 429/circuito aberto.
- Workers AI, Tavily com chave de conta, Nano Banana e restantes rotas sem quota gratuita/overage demonstrados permanecem fail-closed.
- O verificador independente local está desactivado com limite diário zero. A versão de produção consultada ainda tinha `INDEPENDENT_VERIFIER_ENABLED=true` e limite 10; a publicação local proposta reduz essa superfície e evita consumo não validado.
- O acesso legado de Founder fica explicitamente desactivado na configuração local através de `FOUNDER_LEGACY_LOGIN_ENABLED=false`. A produção consultada não expunha esta variável e continuava na Worker version 323.

### 15.3 Segurança, dados e integrações

- A rota pública `GET /health` no código local devolve apenas `{"status":"degraded"}` (503) ou `{"status":"ok"}` (200), sem detalhes de arquitectura, fornecedores, migrations ou blockers. A produção consultada ainda expunha um diagnóstico detalhado na versão 323; a correcção só pode ser considerada aplicada após deployment e smoke test público.
- Backup D1 de 21-12-2026 validado: `backups/production/niculeseu-company-crm-2026-12-21.sql`, 945.208 bytes, modo `0600`, SHA-256 `8d5964c7cb688b32ac89b0780714c8b1bfc9098bb6c11df6c7d2db8f870619fb`; integridade SQLite `ok`, sem violações de chaves estrangeiras. Antes de qualquer escrita/migration em produção, produzir novo export datado de 22-12 e confirmar a sua restauração.
- Migrations 0043–0046 passaram teste de aplicação/reaplicação em cópia SQLite isolada. Continuam pendentes na D1 de produção; não foram aplicadas.
- B2 mantém escrita e limpeza multipart bloqueadas enquanto o inventário de utilização/versões retidas não estiver certificado. Para caber no limite Free do Worker, `MEDIA_MULTIPART_CLEANUP_ENABLED` fica ausente em produção (ausência equivale a bloqueio no código) e `B2_MULTIPART_CLEANUP_ENABLED=false` mantém o bloqueio específico B2. WhatsApp não está activado porque os secrets de verificação/assinatura e o canal de workspace não estão configurados. Notion está limitado a leitura, sem prova de acesso completo às páginas partilhadas.

### 15.4 Estado de entrega

Na consulta remota de 22-12-2026, Worker `niculeseu-company-api` permanecia na versão 323, 100% do tráfego, deployment de 21-12-2026; Pages permanecia associado ao commit `cb29bad0b6a76cae4f92773402539fffdaec6e30`. O repositório local mantém alterações de código, testes, migrations e documentação ainda não commitadas. Não declarar a Fase 3 certificada nem passar para a Fase 4B até que:
1. O conjunto validado seja commitado e integrado no repositório principal com CI verde.
2. O Worker seja publicado sem perder secrets/bindings e a versão/deployment sejam confirmados.
3. A resposta pública de `/health` seja testada em produção e não exponha detalhes.
4. Seja criado backup D1 actual, migrations 0043–0046 aplicadas na ordem aprovada e verificadas no ledger.
5. Pages seja publicado e o commit de produção confirmado.
6. Os smoke tests e o rollback da versão anterior sejam documentados.

**Estado em 22-12-2026: Fase 3 EM CURSO.** Validação local aprovada; publicação e alterações D1 ainda não realizadas.


## 16. Evidência pós-publicação e fecho da Fase 3 — 22-12-2026

Esta secção é o registo mais recente e **prevalece sobre os snapshots históricos das secções 14.4 e 15.4**, que descreviam o estado anterior à integração e publicação.

### 16.1 Repositório, CI e Pages

- PR #151 integrou o conjunto de Fase 3 (85 ficheiros) na branch `main`; o gate remoto passou com 276 testes Node e 325 testes Python.
- PR #152 corrigiu o limite de variáveis da conta Cloudflare Free sem abrir plano pago; o gate remoto voltou a passar com a mesma suite. O controlo de limpeza multipart B2 continua fail-closed.
- Commit actual de `main`: `52c9e5de4f6acba957b67a4cf9895f09d0ab1d8c`.
- Pages deployment de produção `a49fa1f8-21b7-406d-968e-c2443cf263e1`: `success`, associado ao commit acima.

### 16.2 Worker activo e salvaguardas

- Worker deployment activo `8afe1a52-f9e6-4de7-9356-1627f956c47f`: versão 325 (`b2ad515b-a785-41fe-a6b6-05cfeb87033a`), 100% do tráfego.
- Conteúdo do módulo activo obtido pela API Cloudflare: SHA-256 `c7330dcfc246772b4cf8acbe2462ffcd62103b8c1dc46baff026075fc0d4741c`, idêntico ao bundle local validado no dry-run.
- Bindings preservados: 53 variáveis `plain_text`, 11 bindings `secret_text`, D1 `DB` e AI `AI`. Os valores dos Secrets não foram lidos nem alterados. A contagem de variáveis + Secrets é 64, no limite Free documentado pela resposta de deployment.
- Gates verificados na versão activa: `FOUNDER_LEGACY_LOGIN_ENABLED=false`; OpenRouter `billing_mode=unknown`, quota e overage não confirmados; `INDEPENDENT_VERIFIER_ENABLED=false` e limite diário 0; `B2_STORAGE_USAGE_VERIFIED=false` e `B2_MULTIPART_CLEANUP_ENABLED=false`. As atestações de Gemini e Z.AI mantêm-se em Free/overage desactivado segundo a configuração aprovada pelo Fundador, sem substituir auditoria independente dos painéis de billing.
- No código efectivamente servido, `GET /health` calcula os diagnósticos internamente, mas as respostas são apenas `{"status":"ok"}` (200), `{"status":"degraded"}` (503) ou `{"status":"unavailable"}` (503). O smoke test directo de 22-12 confirmou HTTP 200, `content-length: 15` e corpo exacto `{"status":"ok"}`; nenhum diagnóstico interno foi exposto.
- Testes HTTP de origem/sessão: `GET /api/auth/session` com a origem oficial do Pages e sem cookies/tokens devolveu HTTP 401 `{"authenticated":false}`; origem externa devolveu HTTP 403 `{"error":"Origin not allowed."}`; preflight OPTIONS da origem oficial devolveu HTTP 204. Estes são controlos negativos; não foi realizado login positivo nem lido/alterado qualquer Secret.

### 16.3 D1 e migrações 0043–0046

- Backup actual criado em 22-12-2026: `backups/production/niculeseu-company-crm-2026-12-22.sql`, 945.546 bytes, permissões `0600`, SHA-256 `a6b930e1adc1b98194cb50cd1ab51f70b823ef39e8702bebd5c67af0f7a1a59a`. O backup está guardado na máquina de projecto, fora do Git.
- A restauração isolada desse export passou `PRAGMA integrity_check=ok` e `PRAGMA foreign_key_check` com zero violações. As migrações 0043–0046 foram aplicadas duas vezes à cópia restaurada, sem erros, duplicações ou perda dos dados-base.
- As quatro migrações foram depois aplicadas à D1 de produção, em ordem, através de batch SQL; a API confirmou sucesso em todas. Uma consulta SELECT posterior confirmou as quatro linhas no ledger.
- Verificações read-only pós-migração: 13 agentes (12 empresariais + `FOUNDER_ADVISOR`), 67 tarefas, 0 conversas, tabela `b2_storage_write_locks` presente, índice único parcial WhatsApp presente, briefing agendado do `FOUNDER_ADVISOR` com `enabled=0` e uma permissão activa `audio.synthesize` para `PRODUCER`.
- A API D1 bloqueia `PRAGMA` no endpoint remoto; a integridade foi confirmada na cópia de backup restaurada, e as consultas de produção usadas para confirmar dados foram SELECT/read-only, com `rows_written=0`.

### 16.4 Limites operacionais e decisão de certificação

- B2 continua read-only: não foi feita escrita, remoção ou limpeza multipart. A atestação de consumo total e versões retidas ainda falta.
- WhatsApp não está activado para recepção porque os Secrets de verificação/assinatura e o canal de workspace não estão presentes; envio automático permanece desactivado.
- Notion permanece read-only; a credencial e o acesso às páginas partilhadas não foram certificados end-to-end.
- Workers AI, Tavily com chave, Nano Banana e OpenRouter continuam bloqueados quando quota gratuita/overage/política não estão demonstrados.
- **Estado:** Fase 3 **CERTIFICADA E PUBLICADA** em 22-12-2026. O CI integral passou, Pages está em produção no commit documental mais recente com estado `success`, Worker v325 está a 100%, D1 tem as quatro migrações aplicadas e verificadas, backup actual foi restaurado em SQLite, e os smoke tests HTTP de health/CORS/sessão negativa passaram. A tentativa de sessão sem credenciais foi rejeitada como esperado; não foi feito login positivo nem reutilizado qualquer segredo. As integrações com gates por quota, credenciais ou atestação (B2 escrita, WhatsApp e Notion escrita) continuam intencionalmente limitadas e não devem ser anunciadas como activas. O rollback está disponível para a versão Worker 323 (`9856fd15-ce6a-4a74-b021-e6badcbfa97a`), com o deployment anterior preservado.

