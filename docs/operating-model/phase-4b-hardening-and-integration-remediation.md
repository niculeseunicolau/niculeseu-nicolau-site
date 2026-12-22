# Fase 4B — endurecimento de sessões e desbloqueio seguro de integrações

**Snapshot de auditoria:** 22 de Dezembro de 2026.  
**Estado:** Fase 4B publicada no Worker versão 329 (100% do tráfego) e integrada em `main`; CI e smoke tests HTTP passaram.
**Base de produção:** commit `58a61acb6859a07a83c04e1a21b51aa9d0a30194`; Pages deployment `05ac50c6-ef50-47f5-b626-b5a8a808ec0c`; Worker deployment `1a94f5a4-dcec-4fba-90e4-4606124cae52`.
**Regra:** zero custos não aprovados, menor privilégio, falhar em segurança e reversão documentada.

Este documento complementa a descrição histórica de `phase-4b-security-access-control.md`. O estado histórico da implementação não substitui a fotografia de produção nem os testes da revisão actual.

## 1. Evidência de segurança em produção

Leitura D1 efectuada sem alterações aos dados:

- 1 utilizador `founder`, activo, com MFA activado.
- Matriz `role_permissions`: 39 permissões de Fundador, 22 de Operador e 11 de Auditor activadas. A existência de permissões não significa que existam contas de Operador/Auditor: não existem contas activas desses papéis nesta fotografia.
- 12 linhas históricas em `admin_sessions`; 9 sessões recentes (últimos 7 dias) passam o novo controlo: identidade associada, utilizador activo, MFA activado e verificado, papel actual igual ao papel da sessão e sessão não revogada.
- 3 registos antigos sem identidade continuam no histórico. Não passam o requisito de identidade; no estado observado também não são recentes e já falham o limite de inactividade de 7 dias. Não foram apagados nem revogados em massa. O validador anterior só exigia MFA quando `user_id` não era nulo, pelo que a nova verificação fecha explicitamente essa lacuna.
- 78 eventos em `security_audit_log` no período observado. Os eventos de falha/recusa são registos de controlo e não devem ser classificados automaticamente como intrusão.
- 10 códigos MFA de recuperação não utilizados; nenhum pedido de recuperação de palavra-passe pendente na consulta de auditoria.
- 0 workspaces activos e 0 canais WhatsApp registados.

### Correcção de sessão incluída nesta revisão

O Worker passa a exigir cumulativamente:

1. identidade de utilizador ligada ao hash da sessão;
2. utilizador com estado `active`;
3. `mfa_enabled = 1` na conta actual;
4. `mfa_verified = 1` na identidade associada à sessão;
5. papel guardado na sessão igual ao papel actual da conta e pertencente ao conjunto `founder`, `operator` ou `auditor`.

A criação de sessões também recusa chamadas sem `user_id` e prova MFA. Os três registos históricos sem identidade não passam a validação e permanecem intactos na base de dados; as nove sessões recentes que passam a nova regra permanecem elegíveis. Não foi testado um cookie válido por HTTP nesta auditoria; o teste HTTP sem cookie devolveu 401. A verificação D1 confirma que nove registos recentes satisfazem integralmente a condição usada pelo Worker. Uma reversão do código reabriria a condição antiga, por isso qualquer rollback de emergência deve manter a correcção de sessão ou aplicar uma revogação explícita dos hashes órfãos após nova cópia de segurança e confirmação do Fundador.

## 2. Inventário de Secrets — nomes, não valores

A auditoria consultou apenas os nomes e tipos dos bindings do Worker; nenhum valor secreto foi lido, copiado ou exposto.

Nomes presentes: `ADMIN_TOKEN`, `B2_APPLICATION_KEY`, `B2_KEY_ID`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `GEMINI_API_KEY`, `NOTION_API_KEY`, `NOTION_ID`, `OPENROUTER_API_KEY`, `TAVILY_API_KEY` e `ZAI_API_KEY`.

O par WhatsApp ainda está ausente. Para respeitar o limite de bindings, esta revisão acrescenta suporte a um único Secret `WHATSAPP_WEBHOOK_SECRETS_JSON`, com objecto JSON contendo `app_secret` e `verify_token`. Os dois nomes legados `WHATSAPP_APP_SECRET` e `WHATSAPP_VERIFY_TOKEN` continuam compatíveis, mas não são necessários quando o Secret agregado está presente.

Antes desta revisão, o Worker tinha 53 variáveis simples e 11 Secrets = 64 entradas. A inspecção de referências de runtime encontrou duas variáveis sem utilização no código: `GEMINI_MODEL` e `NANOBANANA_MODEL`. Foram retiradas de `wrangler.toml`; a configuração passa a 51 variáveis + 11 Secrets = 62. Isto liberta duas posições. Com o Secret agregado `WHATSAPP_WEBHOOK_SECRETS_JSON`, a activação WhatsApp consome apenas uma (51 variáveis + 12 Secrets = 63), deixando uma posição para a futura chave B2 read-only `B2_ACCOUNT_AUDIT_CREDENTIALS_JSON` (51 + 13 = 64). Esta segunda chave deve conter `keyId` e `applicationKey` de uma aplicação separada com permissões de inventário read-only. A versão 329 em produção foi inspeccionada: 51 variáveis, 11 Secrets e os bindings D1/AI preservados. A configuração está publicada com 62 entradas variáveis+Secrets.

Não foi feita rotação de credenciais nesta revisão. Uma rotação do `ADMIN_TOKEN` exige primeiro um plano de re-encriptação dos segredos MFA cifrados, porque o token é material de derivação da chave; não deve ser rodado isoladamente.

## 3. Estado e plano de cada integração

| Serviço | Estado confirmado | Caminho seguro para desbloquear |
|---|---|---|
| Gemini | Segredos presentes; atestações Free e overage desactivado preservadas conforme configuração do Fundador. | Manter a política actual. Testar cada modelo com sessão Fundador e registo de quota; não alterar atestações sem nova confirmação. |
| Z.AI | Segredo presente; GLM-4.7-Flash, GLM-4.5-Flash e GLM-4.6V-Flash têm flags Free do Fundador configuradas. | Manter a política actual. Validar limites e resposta real sem imprimir credenciais. |
| OpenRouter | Segredo presente; plano/quota gratuitos e overage não comprovados. | Continuar bloqueado. Só mudar quando a conta demonstrar limite Free suficiente e overage efectivamente desactivado. |
| Workers AI | Binding `AI` presente; plano de facturação da conta não confirmado e flags de custo permanecem falsas. | O modelo de teste passa para `@cf/zai-org/glm-4.7-flash`, listado pela Cloudflare como disponível no Workers Free. O endpoint continua a exigir as três confirmações de política antes de chamar `env.AI.run()`. |
| Tavily | Secret da chave presente; quota de conta e overage continuam não confirmados. | Search/Extract usa primeiro modo `keyless`, sem enviar a chave. A chave só pode ser usada depois de ambas as atestações Free e overage desactivado serem verdadeiras. Sem elas, rate-limit termina em erro; não há fallback para chave. |
| Nano Banana | Secret `NANOBANANA_API_KEY` ausente; créditos Free, overage, aprovação e hosts de saída não confirmados. | Continuar bloqueado. Não substituir silenciosamente por modelo pago nem activar qualquer fallback de imagem sem verificar preço, quota e controlo de cobrança. |
| Backblaze B2 | Chave actual está limitada ao bucket `pechoty2`; inventário de versões nesse bucket existe; consumo total da conta/outros buckets não está demonstrado. | Criar uma chave separada de auditoria read-only com permissões mínimas para listar buckets, metadados e versões. Não adicionar permissões de escrita ou eliminação. |
| WhatsApp Cloud API | Código de webhook assinado existe; os dois Secrets em falta e nenhum workspace/canal existem. | Após publicar a remoção das duas variáveis obsoletas, configurar os dois Secrets na Cloudflare, criar workspace real, mapear Phone Number ID e validar evento assinado. Manter apenas inbound; sem envios automáticos. |
| Notion | `NOTION_API_KEY` e `NOTION_ID` presentes; prova existente limita-se à identidade da integração. | Partilhar explicitamente páginas de teste com a integração e executar Search + leitura de página por sessão Fundador. Escritas continuam desactivadas. |

## 4. Tavily — utilização sem chave e sem fallback pago

O cliente `worker/tavily.js` já tenta Search/Extract em modo keyless antes de considerar qualquer chave. A documentação oficial da Tavily descreve acesso keyless a Search e Extract; o modo pode ter limites/indisponibilidade partilhados e não é uma garantia de capacidade ilimitada.

Nesta revisão, o estado passa a distinguir explicitamente:

- `keyless_execution_enabled`: acesso sem enviar a chave de conta;
- `account_key_execution_enabled`: só verdadeiro com chave, quota Free confirmada e overage desactivado;
- `execution_mode`: `keyless_only` enquanto as duas atestações da chave não forem verdadeiras;
- `account_key_blocked_reason`: explica o bloqueio sem revelar qualquer segredo.

O campo `execution_enabled` continua a descrever a disponibilidade do caminho keyless, não autorização para usar a chave paga. A chave fica fora do pedido keyless. Respostas 429/432/433 não autorizam fallback sem as duas atestações; respostas 401/403 e erros comuns nunca fazem fallback.

## 5. Workers AI — caminho Free condicionado

A documentação oficial Cloudflare consultada indica 10.000 Neurons gratuitos por dia, partilhados pela conta e reiniciados às 00:00 UTC. No Workers Free, pedidos depois do limite falham com HTTP 429 / código 3036; no Workers Paid, a utilização acima da franquia é cobrada a USD 0,011 por 1.000 Neurons. Assim, a presença do binding ou do modelo na lista Free não prova que a conta não tenha cobrança.

O modelo de teste antigo `@cf/meta/llama-3.1-8b-fast-v2` não foi confirmado na documentação actual consultada. O teste preparado usa `@cf/zai-org/glm-4.7-flash`, indicado pela Cloudflare como modelo que permanece disponível no Workers Free. A chamada usa `rejectIfBusy: true` e não tem fallback para outro fornecedor.

**Bloqueio mantido:** `WORKERS_AI_BILLING_MODE=unknown`, `WORKERS_AI_FREE_QUOTA_CONFIRMED=false` e `WORKERS_AI_PAID_OVERAGE_DISABLED=false`. Não foi validado o plano de facturação da conta; por isso não se marca como Free nem se activa a execução.

## 6. Backblaze B2 — auditoria read-only antes de escrita

O bloqueio actual é correcto. `B2_STORAGE_USAGE_VERIFIED` permanece falso; o número `B2_OTHER_BUCKETS_BYTES=0` não constitui prova de ausência de dados noutros buckets. `checkB2StorageHeadroom()` só autoriza quando existe uma atestação explícita e um valor numérico validado, além da reconciliação entre D1 e o inventário versionado do bucket configurado.

A chave actual não permite inferir o consumo global da conta porque está restrita ao bucket `pechoty2`. A auditoria completa requer uma segunda chave Backblaze, separada da chave de upload, com capacidades read-only para `listBuckets`, `readBuckets` e `listFiles` (e `listAllBucketNames` quando a chave tiver restrição por bucket e precisar de listar os nomes de todos os buckets). `readFiles` só deve ser adicionada se for necessário ler o conteúdo dos objectos; não é necessária para somar o tamanho das versões listadas. Não conceder `writeFiles`, `deleteFiles`, `writeBuckets`, `deleteBuckets` ou gestão de chaves a esta chave de auditoria. O par `keyId` + `applicationKey` será armazenado como um único Secret JSON `B2_ACCOUNT_AUDIT_CREDENTIALS_JSON`, preservando o limite de 64 bindings e separando a identidade read-only da chave actual de armazenamento.

Para cada bucket, paginar `ListObjectVersions` até terminar e somar todas as versões; contabilizar separadamente delete markers, uploads multipart incompletos, versões retidas e buckets não usados pela aplicação. Comparar o inventário com as linhas D1 e reservas pendentes. Só depois recalcular a margem da conta e avaliar o bloqueio. Limpeza multipart deve permanecer separada da escrita normal, com relatório prévio e aprovação específica.

## 7. WhatsApp — activação inbound sem comprometer a conta

A produção não tem workspaces nem linhas `workspace_channels` para WhatsApp. Os dois Secrets obrigatórios continuam ausentes. O endpoint `/api/webhooks/whatsapp` já verifica o challenge e assinatura HMAC-SHA256 do corpo original, limita o tamanho e faz deduplicação antes da fila de revisão.

Sequência para activação:

1. Publicar a configuração com 51 variáveis simples e 11 Secrets, preservando os 11 Secrets existentes.
2. Criar o Secret `WHATSAPP_WEBHOOK_SECRETS_JSON` directamente na Cloudflare, com `app_secret` e `verify_token`; nunca os enviar pelo chat nem os colocar em `wrangler.toml`. Os dois Secrets individuais continuam aceites por compatibilidade, mas não são necessários.
3. Criar o workspace real e mapear `workspace_channels.external_account_id` para o Phone Number ID correcto, com estado inicial `testing`.
4. Configurar o callback Meta para `/api/webhooks/whatsapp`, subscrever `messages` e validar o GET challenge.
5. Enviar uma mensagem de teste de uma conta autorizada e confirmar assinatura, deduplicação, persistência e fila de revisão. Só então marcar canal `active`.

O fluxo actual é inbound-only. Não enviar respostas, mensagens de marketing ou notificações através de uma credencial de entrada. Qualquer capacidade outbound requer um âmbito separado, token adequado e aprovação explícita do Fundador.

## 8. Notion — identidade não equivale a conteúdo autorizado

A chave e o identificador da integração estão presentes. O teste de identidade (`GET /users/me`) não prova acesso a páginas. A integração deve receber partilha explícita apenas nas páginas que o Fundador escolher; em seguida, executar pesquisa e leitura de uma página de teste, verificando os identificadores e permissões. As rotas de escrita permanecem desactivadas.

## 9. Rollback e critérios de aceitação

- Não existem migrações D1 nem alterações aos 12 agentes nesta revisão.
- Nenhum valor de Secret foi lido ou alterado.
- Gemini/Z.AI, OpenRouter, Nano Banana e B2 conservam os bloqueios/políticas actuais; Workers AI não executa enquanto as três flags não forem confirmadas.
- A correcção de sessão é requisito de segurança e deve permanecer num rollback. Não restaurar autenticação de sessão sem identidade/MFA.
- A reversão das duas variáveis removidas só deve ocorrer se houver prova de consumidor de runtime. Não voltar a introduzir `GEMINI_MODEL` ou `NANOBANANA_MODEL` apenas para preencher slots.
- Antes de publicar: testes Node e Python completos, `scripts/final-validation.sh`, `wrangler deploy --dry-run`, revisão de diff e CI verde.
- Depois de publicar: confirmar versão/percentagem de tráfego, Pages deployment, `/health` sanitizado, sessão sem autenticação 401, origem não permitida 403, login MFA positivo e rejeição de sessão sem identidade. Não executar testes de escrita em B2 nem enviar WhatsApp outbound.

## 10. Referências oficiais consultadas

- Tavily Search/Extract e acesso keyless: https://docs.tavily.com/documentation/api-reference/introduction
- Tavily keyless-first: https://www.tavily.com/blog/keyless-access
- Cloudflare Workers AI pricing e Neurons: https://developers.cloudflare.com/workers-ai/platform/pricing/
- Cloudflare Workers AI erros de quota (3036): https://developers.cloudflare.com/workers-ai/platform/errors/
- Cloudflare modelos disponíveis em Workers Free (changelog 28-07-2026): https://developers.cloudflare.com/changelog/post/2026-07-28-models-require-workers-paid/
- Backblaze capabilities de chaves: https://www.backblaze.com/docs/cloud-storage-application-key-capabilities
- Backblaze listar versões de ficheiros: https://www.backblaze.com/apidocs/b2-list-file-versions
- Cloudflare configuração de Secrets requeridos: https://developers.cloudflare.com/workers/wrangler/configuration/#secrets-configuration-property

## 11. Evidência final de publicação e HTTP — 22-12-2026

- GitHub PR `#155` integrada em `main` no commit `58a61acb6859a07a83c04e1a21b51aa9d0a30194`; CI `51040958294` terminou `success`.
- Cloudflare Pages deployment `05ac50c6-ef50-47f5-b626-b5a8a808ec0c`, URL `https://05ac50c6.niculeseu-nicolau-site.pages.dev`, estado `success`.
- Worker version `329`, ID `36a11d95-e0b0-41c6-9880-453031f9bafc`, deployment `1a94f5a4-dcec-4fba-90e4-4606124cae52`, `100%` do tráfego.
- Bundle principal: 744.584 bytes; SHA-256 `83b7698efc95766d6aeb985129e46845e16c8562c834cc0036853b09bce7d1a4`.
- Bindings inspeccionados sem ler valores secretos: 51 `plain_text`, 11 `secret_text`, 1 D1 e 1 AI. As duas variáveis obsoletas `GEMINI_MODEL` e `NANOBANANA_MODEL` não existem nesta versão.
- `GET /health`: HTTP `200`, corpo exacto `{"status":"ok"}`. Não expõe estado interno, nomes de provedores ou configurações.
- `GET /api/auth/session` sem cookie e com origem oficial: HTTP `401`, `{"authenticated":false}`.
- Mesma rota com origem `https://attacker.invalid`: HTTP `403`, `{"error":"Origin not allowed."}`.
- `OPTIONS /api/auth/session` a partir da origem oficial: HTTP `204`.
- A autenticação positiva com cookie de Fundador não foi simulada nem testada com credenciais nesta revisão. A D1 confirmou 9 sessões recentes que satisfazem integralmente o novo gate; o Fundador deve confirmar a entrada normal no escritório.

## 12. Pontos pendentes de activação

A Fase 4B de segurança foi publicada, mas a activação comercial das integrações não é declarada concluída: WhatsApp aguarda `WHATSAPP_WEBHOOK_SECRETS_JSON`, workspace real e Phone Number ID; B2 aguarda `B2_ACCOUNT_AUDIT_CREDENTIALS_JSON` read-only e inventário global de versões; Notion aguarda pesquisa/leitura real de página partilhada; Tavily keyless está disponível, mas a chave da conta permanece bloqueada; Workers AI, OpenRouter e Nano Banana permanecem bloqueados até confirmação de custo/overage. Gemini e Z.AI mantêm as atestações configuradas pelo Fundador.

## 13. Reconciliação operacional posterior — 22-12-2026

Esta secção complementa o snapshot de publicação da secção 11. Não substitui os testes históricos nem transforma integrações condicionadas em integrações activas.

### Produção e repositório

- GitHub `main`: commit `0b670281c91e6c8fb942cceaf9c05c835ce4cf75` (`Registar evidência de produção da Fase 4B`). A branch `main` local foi sincronizada por fast-forward e ficou igual a `origin/main`; a branch local histórica `phase-4b-session-integration-hardening` foi preservada.
- GitHub Actions: workflow `Pechoty platform validation`, run `51042735023`, evento `push`, estado `completed`, conclusão `success` para o commit `0b670281c91e6c8fb942cceaf9c05c835ce4cf75`.
- Cloudflare Pages: deployment `be8249b0-611f-44b4-bc0f-fcc22288add2`, URL `https://be8249b0.niculeseu-nicolau-site.pages.dev`, ambiente `production`, commit `0b670281c91e6c8fb942cceaf9c05c835ce4cf75`, estado `success`.
- Cloudflare Worker: deployment `d051e101-8d0c-4134-be88-af05a45a6be1`; versão `330`, ID `fc8948f0-5593-40bd-8391-29a160d335cb`, `100%` do tráfego. A API da Cloudflare devolveu 51 bindings `plain_text`, 11 `secret_text`, um binding D1 e um binding AI. Foram consultados apenas nomes/tipos de Secrets; nenhum valor foi lido.
- A diferença entre o snapshot da secção 11 (Worker 329 / Pages `05ac50c6…`) e esta secção é temporal: a secção 11 regista a primeira publicação da Fase 4B; esta secção regista a publicação posterior do commit de reconciliação documental na `main`.
- Smoke test público da versão 330: `GET https://niculeseu-company-api.niculeseunicolau.workers.dev/health` devolveu HTTP `200`, `Content-Length: 15` e corpo exacto `{"status":"ok"}`. Não foram expostos detalhes internos, modelos, fornecedores, bindings ou diagnósticos.
- Flags de execução confirmadas na versão 330: Gemini `GEMINI_BILLING_MODE=free`, `GEMINI_FREE_QUOTA_CONFIRMED=true`, `GEMINI_PAID_OVERAGE_DISABLED=true`; Z.AI `ZAI_BILLING_MODE=free`, `ZAI_FREE_QUOTA_CONFIRMED=true`, `ZAI_PAID_OVERAGE_DISABLED=true`. OpenRouter permanece com `billing_mode=unknown`, `free_quota_confirmed=false` e `paid_overage_disabled=false`; Workers AI permanece com billing `unknown`, quota Free `false` e overage desactivado `false`; Tavily API key fallback permanece com quota Free `false` e overage desactivado `false`.

### Política de execução e custos observada

- `FOUNDER_LEGACY_LOGIN_ENABLED=false`.
- `AGENT_AUTOMATIONS_ENABLED=false`, `AGENT_SCHEDULER_EXECUTION_ENABLED=false` e `AGENT_AUTO_RECOVERY_ENABLED=false`.
- `INDEPENDENT_VERIFIER_ENABLED=false` e `INDEPENDENT_VERIFIER_DAILY_LIMIT=0`; por isso, não existe aprovação automática independente nesta configuração. As dez tarefas concluídas observadas permanecem em `needs_human_review`.
- Gemini e Z.AI continuam com as atestações configuradas `billing_mode=free`, quota gratuita confirmada e overage pago desactivado. Estas flags representam atestações de configuração do Fundador; não são uma leitura independente dos painéis de facturação dos fornecedores.
- OpenRouter continua bloqueado: billing, quota Free e overage não estão confirmados.
- Workers AI continua bloqueado: billing desconhecido, quota Free não confirmada e overage não desactivado.
- Tavily mantém a distinção entre acesso keyless e utilização da chave de conta. A quota gratuita e a protecção contra overage da chave de conta não estão confirmadas.
- Backblaze B2 continua com `B2_STORAGE_USAGE_VERIFIED=false`; escrita e limpeza multipart permanecem bloqueadas. A presença de `B2_OTHER_BUCKETS_BYTES=0` não prova que os outros buckets estejam vazios.
- Nano Banana permanece desactivado. Não houve activação de fornecedores, teste que consuma quota, alteração de Secret ou operação paga nesta reconciliação.

### Estado operacional da D1 — consultas somente de leitura

As consultas efectuadas após a publicação não alteraram registos (`SELECT` apenas):

| Indicador | Valor observado |
|---|---:|
| Agentes empresariais activos | 12 |
| `FOUNDER_ADVISOR` activo e separado | 1 |
| Tarefas pendentes | 29 |
| Tarefas falhadas | 28 |
| Tarefas marcadas concluídas | 10 |
| Tarefas concluídas com `needs_human_review` | 10 |
| Tarefas concluídas com verificação `passed` | 0 |
| Tarefas falhadas com tentativas esgotadas | 27 |
| Tarefas pendentes sem agente atribuído | 1 |
| `task_runs` históricos | 96 |
| `task_tool_executions` registadas | 0 |
| Conhecimento empresarial aprovado | 0 |
| Memórias operacionais | 0 |
| Leads | 0 |
| Workspaces de cliente activos | 0 |
| Canais WhatsApp registados | 0 |

O último `task_run` observado começou em `2026-12-19T08:05:24.565Z`. Não foi encontrado trabalho em execução na consulta. Estes números não autorizam a reexecução em massa, a limpeza de filas ou a activação do scheduler. As tarefas históricas devem ser triadas individualmente, com preservação de evidência e sem duplicar contactos, publicações ou custos.

### Falhas históricas e limites de diagnóstico

- Dois registos de tarefas datados de 18-12-2026 terminaram com `body is not defined`: uma tarefa de diagnóstico atribuída a MOTHER e a tarefa diária de ideação atribuída a RESEARCH. Os registos associam-se a modelos Gemini que estavam configurados nos canais daquela data (`gemini-3.8-flash` e `gemini-4-hydrogen`).
- O Worker actual foi revisto estaticamente nas funções de execução, routing, verificação e ferramentas. Não foi localizada uma referência `body` não declarada nesses caminhos actuais. A D1 conserva a mensagem de erro, mas não contém stack trace que identifique a linha causadora. Por isso, a origem histórica exacta não está provada e a falha não deve ser declarada corrigida apenas por ausência de reprodução estática.
- A versão actual do routing e as flags de execução diferem das utilizadas nas execuções históricas. Não foram repetidas tarefas nem feitas chamadas aos modelos para tentar reproduzir a falha.

### Distribuição das execuções históricas e correcções já presentes no código

A consulta agregada a `task_runs` devolveu 96 execuções: 86 `failed` e 10 `completed`, distribuídas por 38 tarefas distintas. Os erros são tentativas/run records, não 86 tarefas independentes. Os principais grupos registados foram:

- `AGENT_DELIVERABLE_TYPE_INVALID` sem detalhe do tipo: 31 execuções. O campo com o tipo exacto não foi preservado nesses registos; não é seguro adivinhar qual alias falta nem tornar o parser permissivo.
- Gemini HTTP `429` (limite/quota do fornecedor): 13 execuções.
- Gemini HTTP `503` (saturação temporária): 11 execuções.
- Gemini timeout combinado com Z.AI HTTP `429`: 10 execuções.
- `body is not defined`: 4 execuções, correspondentes a 2 tarefas históricas.
- Gemini HTTP `503` em resposta curta: 3 execuções adicionais; `AI_NO_FREE_QUOTA_CONFIRMED_PROVIDER`: outras 3.
- Foram ainda registados erros isolados de Z.AI `429`/timeout e de JSON de avaliação de formação incompleto/inválido.

O código actual já normaliza `research_ideation` e `briefing_diario` para `analysis`. O `git blame` situa esses aliases no commit `be9da4a`, de 21-12-2026; as falhas correspondentes ocorreram em 19-12-2026. Os testes actuais incluem ambos os tipos e passaram. Isto demonstra uma correcção posterior para esses aliases concretos, mas não prova que as tarefas antigas tenham sido recuperadas nem explica os 31 erros sem tipo detalhado.

**Conclusão técnica do motor:** o problema histórico combina incompatibilidades do contrato JSON de entrega, limites de quota/capacidade dos fornecedores e erros de execução sem stack trace suficiente. O parser actual continua intencionalmente fechado para tipos desconhecidos. A próxima correcção deve reforçar o contrato/schema enviado ao modelo e guardar, de forma sanitizada, a categoria do tipo recebido, sem persistir conteúdo pessoal do prompt nem aceitar categorias arbitrárias. As falhas de provider devem continuar a respeitar backoff/circuit breaker e não podem gerar reexecuções em massa.

### Telemetria histórica dos fornecedores

A tabela `provider_health` mantém apenas registos históricos; o último `last_attempt_at` observado é de 21-12-2026. Valores acumulados consultados, não testes de disponibilidade em tempo real:

| Fornecedor / canal | Sucessos | Falhas | Última tentativa registada |
|---|---:|---:|---|
| Gemini Standard | 24 | 51 | 19-12-2026 |
| Gemini Advanced | 3 | 14 | 19-12-2026 |
| Z.AI Standard | 12 | 37 | 19-12-2026 |
| Z.AI Advanced | 7 | 10 | 21-12-2026 |
| OpenRouter Standard | 0 | 3 | 21-12-2026 (HTTP 429) |
| OpenRouter Advanced | 4 | 0 | 19-12-2026 |
| Tavily Standard | 3 | 2 | 21-12-2026 |

A telemetria de `provider_usage_daily` regista pedidos e, quando o fornecedor devolve, tokens; não contém custo monetário facturado nem prova de que uma chamada futura continuará dentro da quota. Os sucessos antigos do OpenRouter Advanced não anulam a política actual de bloqueio por billing, quota e tratamento de dados.

### Plano P0 de correcção — proposto, ainda não executado

1. **Preservar antes de tocar na fila.** Produzir uma exportação D1 actual, descarregar e restaurar numa base isolada, validar integridade e contagens; conservar o export e os hashes. Não apagar, reatribuir, reiniciar ou reabrir as 28 tarefas falhadas/29 pendentes em massa.
2. **Fechar o contrato de entrega.** Rever os prompts e o `AGENT_ACTION_PLAN_SCHEMA` para que os três fornecedores elegíveis recebam o mesmo contrato JSON explícito. Manter a lista de tipos/aliases fechada. Guardar apenas o tipo recebido sanitizado e a categoria do erro; nunca o prompt integral, dados de cliente ou segredos. Testar campos em falta, JSON malformado, tipo conhecido, alias histórico e tipo desconhecido.
3. **Manter a recuperação limitada.** O código já tem uma tentativa de reparação controlada do plano. Não acrescentar ciclos indefinidos: se a reparação falhar, a tarefa deve terminar em erro legível, conservar a causa e não executar ferramentas.
4. **Pilotar manualmente, uma tarefa de cada vez.** Após autorização específica do Fundador para chamadas de modelo, executar primeiro uma tarefa interna sem acção externa e com limite de tokens baixo, usando apenas Gemini ou Z.AI sob as atestações Free-only existentes. Confirmar o provider/model realmente seleccionados e guardar o uso devolvido. Não usar OpenRouter, Workers AI, Tavily com chave de conta, B2 write ou qualquer fallback pago.
5. **Provar uma ferramenta sem efeitos externos.** Num piloto separado, usar apenas uma ferramenta read-only autorizada, como `knowledge.search`; confirmar exactamente um registo `task_tool_executions` concluído, hash/idempotency key consistente e nenhum envio/publicação/contacto. Repetir a mesma operação só em ambiente de teste para provar que o resultado é reutilizado e não duplica a acção.
6. **Verificar a entrega.** Com o verificador independente ainda desligado, manter `needs_human_review` e exigir revisão explícita do Fundador. Não promover tarefas antigas a `passed` por inferência, não usar o executor como seu próprio avaliador e não ligar o scheduler.
7. **Só depois considerar activação gradual.** Exigir pilotos manuais aprovados nos canais Standard e Advanced, ausência de erros de contrato, um registo por ferramenta efectivamente chamada, telemetria de provider, limites de quota confirmados e rollback testado. A activação de scheduler/auto-recovery requer autorização separada do Fundador.

**Critérios de aceitação do P0:** backup D1 restaurável; zero tarefas alteradas durante a triagem; tipos conhecidos normalizados e desconhecidos bloqueados com diagnóstico sanitizado; um piloto manual de texto e um piloto read-only com evidência D1; nenhuma operação externa; revisão humana preservada; quotas/overage sem custo pago; scheduler e auto-recovery continuam `false`.

### Validação local desta reconciliação

- `scripts/final-validation.sh`: resultado `FINAL VALIDATION PASSED` no código local equivalente à `main` remota.
- Node.js: 282 testes aprovados.
- Python: 329 testes aprovados.
- Sintaxe JavaScript/Worker, scripts inline do painel, TOML e verificações de diff passaram.
- O backup Git de segurança da branch anterior foi verificado com `git bundle verify`; SHA-256: `c5553233dcbded9c27de517e8d1decff4e2e1489ab1f02d3e957614c2feb4972`.
- Não foi feito deploy, push, alteração D1, migração, mudança de Secret, alteração de bindings, chamada de fornecedor, envio WhatsApp, publicação social ou escrita no B2/Notion.

**Decisão operacional:** a Fase 4B de sessão e controlo de acesso permanece publicada. A operação multiagente e a execução comercial não podem ser certificadas como prontas enquanto não existirem execuções reais de ferramentas, tarefas verificadas, conhecimento empresarial aprovado e percursos comerciais demonstrados. A automação continua desligada por segurança.
