# Pechoty Entertainment — Arquitectura Técnica de Execução (Fase 3)

**Estado:** desenho técnico para validação do Fundador  
**Base aprovada:** Fases 1 e 2 integradas na `main`.  
**Âmbito:** arquitectura de runtime, dados, execução, segurança, modelos, integrações, observabilidade, recuperação e sequência de implementação.  
**Fora do âmbito:** migrações executadas, criação/activação de agentes, filas, cron triggers, alteração de segredos ou mudanças de produção. A implementação só começa depois da aprovação deste desenho.

---

## 1. Inventário técnico confirmado

### 1.1 Topologia actualmente existente

| Camada | Recurso confirmado | Função actual |
|---|---|---|
| Website e painel | Cloudflare Pages `niculeseu-nicolau-site` | Frontend estático e painel administrativo |
| Proxy | Pages Function `functions/api/[[path]].js` | Encaminha `/api/*` para o Worker |
| API e runtime | Worker `niculeseu-company-api` | Autenticação, CRM, IA Mãe, agentes e operações |
| Dados | D1 `niculeseu-company-crm` | Leads, agentes, tarefas, execuções, eventos e aprovações |
| Inferência | Binding Workers AI, segredo Gemini e configuração Groq | Encaminhamento de pedidos para modelos, sujeito a teste funcional |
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

Dados observados na consulta de leitura:
- 12 registos de agentes, todos com estado `active`.
- 0 tarefas registadas.
- 0 execuções em `task_runs`.
- 0 aprovações pendentes ou concluídas.
- 1 evento operacional.
- As tabelas operacionais e de sessão estão presentes.

Os 12 registos são o catálogo legado inicial. Não constituem a decisão final de dimensionamento da Fase 2. Devem ser avaliados e mapeados para os perfis aprovados antes de qualquer activação ou criação adicional.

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
- `/api/admin/leads`

O endpoint de orquestração actual solicita ao modelo um plano JSON limitado a oito tarefas e regista tarefas pendentes. A execução de cada tarefa é iniciada explicitamente pelo painel. O código não apresenta um consumidor de filas nem um handler de execução agendada. Portanto, a operação actual é assistida e controlada, não autónoma em background.

### 1.4 Limites e riscos identificados

1. A tabela `tasks` não contém ainda campos estruturados para responsável de revisão, aprovador, prazo, dependências, risco, critérios de aceitação, evidências ou bloqueios.
2. `task_runs` regista fornecedor, modelo, entrada, saída, erro e tempos, mas não implementa por si só leasing, idempotência ou política de retries.
3. O catálogo `agents` guarda competências e instruções em JSON/texto, mas não tem uma matriz formal de permissões por ferramenta.
4. Existem dois ficheiros com prefixo `0003`: `0003_admin_sessions.sql` e `0003_operational_intelligence.sql`. A D1 contém os objectos de ambos, mas não contém a tabela `d1_migrations`. A sequência histórica não deve ser inferida nem reaplicada.
5. O endpoint público `/health` consulta e devolve contagens internas. Deve ser reduzido a um estado mínimo de disponibilidade, sem expor métricas internas.
6. A API depende de segredos como `ADMIN_TOKEN` e `GEMINI_API_KEY`. A existência de referências a segredos no código/configuração não prova que cada segredo esteja actualmente definido ou funcional.
7. O painel pode apresentar fornecedores como configurados por presença de binding/segredo; isso não substitui um teste real de inferência.
8. A configuração de Workers Builds está a publicar correctamente o Worker. O estado terminal `stopped` com `build_outcome=success` é normal. Não é necessário alterar o comando de deploy por causa desse estado.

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

- Fazer inventário dos 12 agentes existentes e comparar cada um com os perfis aprovados na Fase 2.
- Identificar correspondências, redundâncias, lacunas e funções que devem ser fundidas.
- Preservar IDs e histórico dos agentes sempre que possível.
- Não activar novos agentes nem alterar atribuições de modelo até aprovação do mapa de reconciliação.
- Um perfil lógico não obriga a uma instância dedicada.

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

| Fornecedor | Situação observada | Papel previsto |
|---|---|---|
| Gemini | Código e segredo referenciados; teste real ainda não comprovado nesta investigação | Modelo principal quando validado |
| Groq | Adaptador no código; presença da chave não confirmada | Alternativa para tarefas adequadas, após teste |
| Workers AI | Binding `AI` confirmado no build | Alternativa/fallback após teste funcional |
| Ollama | Não existe adaptador activo confirmado neste Worker | Integração local futura, opcional |
| Notion | Ainda não integrado no fluxo actual | Conector de conhecimento futuro, após definir permissões |

O Model Gateway deve aplicar timeout, limites de saída, tratamento de erros, fallback explícito, registo de fornecedor/modelo e controlo de dados enviados. Não colocar chaves no frontend, D1, GitHub ou logs.

## 6. Aprovações e segurança

### 6.1 Autenticação e autorização

A implementação actual usa `ADMIN_TOKEN` para iniciar uma sessão, gera token aleatório, guarda o hash na tabela `admin_sessions` e envia cookie `HttpOnly`, `Secure`, `SameSite=Lax` com validade de 14 dias.

Evolução necessária:
- Verificar autenticação em todas as rotas administrativas.
- Aplicar autorização por acção, papel e recurso, não apenas sessão válida.
- Manter segredos exclusivamente nos Worker Secrets.
- Nunca expor tokens, prompts sensíveis ou conteúdo secreto nos logs.
- Proteger login contra tentativas abusivas e validar tamanho/forma dos pedidos.
- Definir rotação e revogação de sessões e credenciais.
- Não tratar CORS ou validação de Origin como substitutos de autenticação.

### 6.2 Portões de aprovação

A aprovação humana deve ser ligada a:
- Tipo exacto de acção.
- Entidade e identificador.
- Versão/hash do conteúdo ou proposta.
- Limites e condições autorizadas.
- Autor, decisor, data e decisão.

Se o conteúdo mudar depois da aprovação, a autorização deixa de cobrir a nova versão. O executor deve bloquear a acção e pedir nova aprovação.

### 6.3 Health e exposição pública

O endpoint `/health` actual devolve contagens operacionais antes da validação de Origin. A versão futura deve devolver apenas disponibilidade mínima e não revelar número de agentes, leads, tarefas, execuções ou aprovações. Diagnósticos detalhados exigem sessão administrativa.

## 7. Integrações e limites de custo

- Cloudflare Pages, Workers e D1 permanecem a base.
- Groq, Gemini e Workers AI são activados apenas após teste real e confirmação de limites/condições.
- Ollama é opcional e só funciona quando houver um executor local seguro e disponível.
- Notion só entra depois de definir quais dados podem ser sincronizados e qual é a fonte de verdade.
- WhatsApp não deve ser apresentado como activo até webhook, envio, recepção, consentimento e testes completos estarem concluídos.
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

## 9. Sequência de implementação após aprovação

| Etapa | Trabalho | Critério de saída |
|---|---|---|
| 3A — Baseline | Backup, inventário final, testes de health/auth e reconciliação dos 12 agentes | Estado inicial reproduzível e sem divergências |
| 3B — Dados | Migração aditiva, versionada e testada; compatibilidade do painel | Esquema validado, dados preservados e rollback documentado |
| 3C — Segurança | Autorização, permissões, aprovação ligada à versão e health mínimo | Testes de acesso e bloqueio aprovados |
| 3D — Execução | Reserva, idempotência, retries, dependências e evidências | Tarefa real concluída com rastreabilidade |
| 3E — Orquestração | IA Mãe delega perfis correctos e trata dependências | Plano convertido em tarefas válidas, sem duplicação |
| 3F — Modelos | Testes reais de Gemini, Groq e Workers AI e fallback | Matriz de fornecedores confirmada por evidência |
| 3G — Memória | Políticas de acesso, proveniência, versões e pesquisa | Conhecimento consultado apenas por agentes autorizados |
| 3H — Automação | Activação gradual de eventos/agendamento | Execução recuperável, observável e dentro dos limites gratuitos |

Cada etapa deve ser integrada e testada antes da seguinte. Não fazer grandes alterações simultâneas em Worker, D1 e frontend sem checkpoints.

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

## 11. Decisões bloqueadas até validação

Este desenho não autoriza:
- Criar ou activar instâncias de agentes.
- Executar SQL ou alterar tabelas na D1.
- Criar filas, cron triggers ou automações.
- Alterar Worker Secrets, tokens ou permissões.
- Activar Notion, Ollama, WhatsApp ou outros conectores.
- Publicar, contactar clientes, pagar ou assumir compromissos externos.

**Resultado esperado da Fase 3:** uma arquitectura técnica coerente com o sistema real, sem duplicações e com sequência de implementação verificável. Depois da aprovação do Fundador, a Fase 4 será a implementação controlada desta arquitectura, começando pelo baseline e pela segurança antes de activar autonomia.
