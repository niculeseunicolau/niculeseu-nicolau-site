# Pechoty Entertainment — Inventário e Matriz de Fechamento da Plataforma

**Data da verificação:** 16 de Dezembro de 2026  
**Branch de trabalho:** `audit/platform-closure-inventory-2026-12-16`  
**Base verificada:** `main` — `dae039c5e46b6b3c8772940e112896a483ec7699`  
**Âmbito:** inventário de leitura, consolidação e critérios de aceitação.  
**Natureza desta entrega:** documentação. Não altera código de execução, D1, secrets, bindings, quotas, fornecedores, R2, Pages ou Worker.

## 1. Resultado executivo

A PR #58 está integrada na `main`. O Pages e o Worker foram construídos e publicados a partir do commit de merge. O Worker está na versão 163 com 100% do tráfego; o Pages tem deployment de produção concluído com sucesso. A CI do commit de merge terminou em sucesso.

A aplicação privada possui **16 páginas internas** numa única shell administrativa, implementada sobretudo em `admin.html`, com backend no Worker e persistência em D1. A página pública existe em `index.html`; login, convite/MFA e recuperação de palavra-passe são fluxos de acesso, não páginas funcionais adicionais.

**Não há nesta verificação nenhuma página certificada como FECHADA E VALIDADA.** A fonte estática e os testes de CI não substituem a navegação autenticada, o teste funcional de cada controlo e os percursos de ponta a ponta. A sessão de browser disponível devolveu `No SW`; por isso, a inspecção visual interactiva não foi concluída e não é apresentada como realizada.

### 1.1 Produção confirmada

| Elemento | Evidência observada | Estado |
|---|---|---|
| PR #58 | Merged; commit `dae039c5e46b6b3c8772940e112896a483ec7699` | Confirmado |
| Branch principal | `main` no SHA acima | Confirmado |
| GitHub Actions | Run `49723541368`, conclusão `success` | Confirmado |
| Worker | `niculeseu-company-api`, versão 163, deployment `c191bb96-84c3-4d6b-81b0-2173e716a996`, 100% do tráfego | Confirmado |
| Pages | `niculeseu-nicolau-site`, deployment `bb3db6e6-d35f-4b89-af7d-8c363d121301`, conclusão `success` | Confirmado |
| D1 | `niculeseu-company-crm`, ID `fb7a2b4b-5b92-4d2c-8eb5-4b2f875bfa77` | Confirmado |
| Agentes | 12 registos activos, sem criação/remoção nesta auditoria | Confirmado |
| Bookmark D1 | Bookmark actual obtido por leitura da API | Evidência de ponto temporal; **não é exportação nem prova de restauro** |
| R2 | API devolve 403 / código 10042: activar R2 pelo Dashboard | Bloqueado |
| Binding R2 | Ausente no Worker versão 163 | Bloqueado |
| Media assets | Tabela ausente e migration 0025 não registada no ledger | Bloqueado |

A consulta à D1 foi estritamente de leitura: todas as queries utilizadas reportaram `changed_db=false` e `rows_written=0`.

### 1.2 Divergência documental encontrada

O `README.md` ainda contém referências antigas à PR #58 como “em validação” e ao deployment anterior do Worker versão 162/commit `d0e6c460…`. Essas linhas já não correspondem ao estado confirmado em 16 de Dezembro de 2026 (main `dae039c…`, Worker versão 163 e Pages/Worker publicados para esse commit). A actualização do README fica registada como tarefa de consolidação documental; não foi alterado nesta fase para manter o inventário como entrega isolada.

## 2. Estado real das migrations

O ledger de produção contém migrations até `0021_event_driven_read_tools`. Os ficheiros seguintes existem no repositório `main`, mas não estão aplicados na D1 de produção:

| Migration no repositório | Objectivo | Evidência de produção | Consequência |
|---|---|---|---|
| `0022_public_repository_read_tool.sql` | Adicionar ferramenta limitada `repo.read_file` e grants | Ausente do ledger; registo não existe no catálogo D1 | Agentes não têm essa ferramenta registada em produção |
| `0023_provider_usage_daily_telemetry.sql` | Criar agregados diários de utilização de modelos | Ausente do ledger; tabela `provider_usage_daily` ausente | O painel não dispõe desta fonte de telemetria em D1 |
| `0024_reusable_production_pipelines.sql` | Criar templates e execuções de pipelines reutilizáveis | Ausente do ledger; `pipeline_templates`, `pipeline_runs` e `pipeline_run_steps` ausentes | Os fluxos reutilizáveis existem no código mas não têm as tabelas de produção |
| `0025_owned_media_assets.sql` | Criar o registo privado `media_assets` | Ausente do ledger; tabela `media_assets` ausente | Biblioteca multimédia não pode persistir metadados |

As migrations 0019 e 0020 estão presentes no ledger. Não se deve reaplicar migrations antigas nem inferir a ordem dos dois ficheiros históricos `0003`.

**Backup:** existe um segundo recurso D1 com o nome `niculeseu-company-crm-restore-test-20261212`, mas o nome e os metadados não provam que contém um backup íntegro nem que foi restaurado com sucesso. O bookmark consultado também não é um backup exportado. Não foi criado export nesta auditoria. Antes de qualquer migration de produção é necessário obter uma exportação utilizável, conservar o artefacto, restaurá-lo em ambiente isolado e comparar esquema/contagens.

## 3. Inventário exacto da interface

A ordem abaixo reproduz os grupos e botões da navegação em `admin.html`. A coluna de agente identifica responsabilidades candidatas baseadas nos 12 agentes existentes; não significa que exista uma atribuição exclusiva codificada por página.

| Ordem | Página / rota interna | Finalidade e elementos observados | APIs principais identificadas | Responsabilidade candidata | Estado de fechamento |
|---:|---|---|---|---|---|
| 1 | **Visão geral** — `overview` | Centro de comando; pipeline comercial, princípios, actividade, aprovações do Fundador; actualizar | `/api/admin/overview`, `/api/admin/events`, `/api/admin/approvals`, `/api/admin/metrics/autonomy` | MOTHER, ANALYST, OPERATIONS | **EM TESTES** — dados e API existem; falta navegação autenticada e validação dos números mostrados contra a fonte |
| 2 | **Conversar com IA Mãe** — `chat` | Chat, escolha do canal Standard/Advanced, histórico, nova conversa e envio | `/api/admin/ai/chat` | MOTHER | **BLOQUEADA** — todos os fornecedores permanecem inelegíveis pela política de quota gratuita; não houve chamada real nesta verificação |
| 3 | **Nave-mãe · Canais IA** — `mothership` | Estado dos canais, matriz agente/canal, matriz agente/ferramenta, uso de modelos e regras de encaminhamento | `/api/admin/mothership` | MOTHER, OPERATIONS, ANALYST | **BLOQUEADA** — flags de elegibilidade estão fechadas; telemetria `0023` ausente; configuração de modelos difere entre policy e registry |
| 4 | **Equipa de agentes** — `agents` | Lista dos 12 agentes e respectivas configurações; actualizar | `/api/admin/agents` | OPERATIONS, MOTHER | **EM TESTES** — 12 registos activos confirmados na D1; falta provar a experiência autenticada e a competência individual em execução |
| 5 | **Salas virtuais** — `departments` | Equipas/agentes, produtividade, fila/bloqueios/evidências, aprovações, actividade e mensagens internas; centro de quotas | `/api/admin/department-messages`, `/api/admin/approvals`, `/api/admin/events`, `/api/admin/tasks`, `/api/admin/metrics/autonomy`, `/api/admin/mothership` | OPERATIONS, MOTHER, ADMIN | **EM TESTES** — persistência e permissões requerem teste de envio/leitura entre agentes; consumo/quotas não pode apresentar estimativas como valores reais |
| 6 | **Memória empresarial** — `knowledge` | Base de conhecimento, memória operacional, rascunhos, revisão, histórico e proveniência | `/api/admin/knowledge`, `/api/admin/memory` | MOTHER, RESEARCH, ADMIN, OPERATIONS | **EM TESTES** — migrations 0011 e 0018/19 aplicadas conforme ledger; falta testar criação, aprovação, indexação, controlo de acesso e recuperação |
| 7 | **Tarefas e execução** — `tasks` | Distribuição de objectivo pela IA Mãe, criação manual, fila, dependências, retry/revisão e fluxos reutilizáveis | `/api/admin/orchestrate`, `/api/admin/tasks`, `/api/admin/pipelines`, `/api/admin/approvals` | MOTHER, OPERATIONS, agentes atribuídos | **BLOQUEADA** — a fila existente está em D1, mas as tabelas da migration 0024 não existem; execução de modelos não está elegível |
| 8 | **Documentos gerados** — `documents` | Lista, abertura e pré-visualização de artefactos | `/api/admin/documents` | ADMIN, CREATOR, PRODUCER, OPERATIONS | **EM TESTES** — endpoint e migration 0018 existem; tabela `documents` tinha zero registos na consulta; falta percurso real de criação/abertura |
| 9 | **Biblioteca multimédia** — `media` | Upload, lista, pré-visualização/reprodução e remoção auditada de imagens/áudio | `/api/admin/media-assets` | PRODUCER, CREATOR, ADMIN | **BLOQUEADA** — D1 0025 ausente, R2 desactivado/403, binding ausente, quota e overage por confirmar; botão deve continuar desactivado |
| 10 | **CRM e leads** — `leads` | Lista e pesquisa/filtro de leads, estado comercial | `/api/admin/leads`; ferramentas `crm.lead.read` e `crm.lead.create` | SCOUT (identificação), SALES (qualificação), ANALYST (métricas) | **EM TESTES** — catálogo dá grants de leitura/criação a papéis definidos; D1 tinha zero leads; falta provar criação, origem, deduplicação e ciclo de actualização |
| 11 | **Conteúdo e campanhas** — `editorial` | Pacote editorial com canal, audiência, objectivo, gancho, guião, legenda, prompts, fontes, tráfego pago e pedido de aprovação | `/api/admin/editorial-packages`, `/api/admin/approvals` | MARKETING, CREATOR, PRODUCER, ANALYST | **EM TESTES** — schema operacional 0019 existe; tabela tinha zero pacotes; não existe prova de geração multiformato, revisão e handoff completo |
| 12 | **Hub Social** — `socialhub` | Preparar despacho, seleccionar canais, lista de provedores e fila por rede; registo manual do resultado | `/api/admin/social-hub`, `/api/admin/social-hub/jobs` | MARKETING, ADMIN, ANALYST | **BLOQUEADA** para publicação automática — migration 0020 suporta outbox e handoff manual; não prova autenticação oficial, agendamento externo ou publicação em rede |
| 13 | **Integrações** — `integrations` | Cartões e estado para Gemini, Groq, Workers AI, Tavily, WhatsApp e Notion; teste de ligação onde existe adaptador | `/api/admin/integrations`, `/api/admin/integrations/test` | OPERATIONS, MOTHER | **BLOQUEADA** — credencial não significa quota, permissão, ligação testada ou capacidade operacional; WhatsApp não tem webhook/envio implementados e Notion está “A integrar” |
| 14 | **Formação dos agentes** — `training` | Currículos, casos práticos, treino e avaliação independente | `/api/admin/training`, `/api/admin/agents` | OPERATIONS, ANALYST, agente treinado e avaliador independente | **BLOQUEADA** — 12 módulos existem mas todos em `draft`; duas execuções de treino falharam; fornecedor/elegibilidade não estão disponíveis |
| 15 | **Atendimento e marcações** — `customers` | Espaços de cliente, serviços, horários, webchat, pedidos de marcação e caixa de entrada/resposta | `/api/admin/customer-workspaces`, `/api/admin/department-messages` (mensagens internas), endpoints de atendimento/webchat/appointments no Worker | SUPPORT, COMMUNITY, SALES, ADMIN | **BLOQUEADA** como canal comercial activo — D1 tinha zero workspaces, conversas e marcações; webchat depende de modelo elegível; WhatsApp não está implementado |
| 16 | **Segurança e permissões** — `security` | Contas/equipa, convites, MFA, sessões, papéis, permissões, auditoria e decisões internas | `/api/admin/security/overview`, `/api/admin/security/roles`, `/api/admin/security/agent-permissions`, `/api/admin/security/audit`, `/api/admin/users`, `/api/admin/users/invitations` | ADMIN, OPERATIONS; decisão final do Fundador | **EM TESTES** — controlos e rotas existem; falta teste autenticado de ponta a ponta para convite, MFA, recuperação, revogação e isolamento de papéis |

### 3.1 Interface pública e fluxos transversais

- **Site público:** `index.html`, com secções Início, Serviços, Método, Sobre e Contacto; tradução PT/EN e formulário para `/api/contact`. Não é uma das 16 páginas privadas.
- **Autenticação:** login, convite/activação de conta e MFA, recuperação de palavra-passe, sessão e logout. Não são páginas da navegação principal, mas são dependências de todas as áreas privadas.
- **Estrutura visual:** painel administrativo numa shell única; `admin.html` contém HTML, CSS e grande parte do JavaScript inline. A manutenção monolítica é dívida técnica; qualquer separação futura precisa de testes de paridade e não deve duplicar a aplicação.
- **Inspecção visual:** não concluída. A ligação de browser devolveu `No SW`; não foi possível abrir a sessão autenticada e clicar/controlar as páginas. A consistência visual, responsividade e acessibilidade precisam de validação interactiva.

## 4. API e integração entre módulos

A interface contém referências a 54 caminhos de API distintos, incluindo autenticação, agentes, chat, orquestração, tarefas, CRM, editorial, documentos, conhecimento, memória, Hub Social, clientes, segurança, métricas e integrações. A existência de uma string de URL no HTML ou de um handler no Worker não comprova que o endpoint funciona com o estado actual de D1.

### 4.1 Dependências conhecidas que impedem o fechamento

| Dependência | Estado confirmado | Módulos afectados |
|---|---|---|
| Provider de texto | Gemini, Groq e binding AI configurados no Worker, mas flags de billing/quota/modelo estão falsas; nenhum fornecedor elegível | Chat, MOTHER, orquestração, treino, atendimento, execução de agentes |
| Pesquisa web | Tavily com secret binding presente, mas `TAVILY_FREE_QUOTA_CONFIRMED=false` e `TAVILY_PAID_OVERAGE_DISABLED=false`; handler falha fechado | SCOUT, RESEARCH, CRM/prospecção |
| Pipeline reutilizável | Código e testes na main; migration 0024 e tabelas ausentes em D1 | Tarefas e execução, produção, campanhas, serviço comercial |
| Telemetria de provider | Código de telemetria existe; migration 0023/tabela ausente | Nave-Mãe, quotas e relatórios de uso |
| Repository read tool | Código allowlisted; migration 0022 e registo/grants ausentes em D1 | SCOUT/RESEARCH/MOTHER e ferramenta interna de leitura |
| Biblioteca privada | Código existe; migration 0025, tabela e R2 ausentes | Biblioteca multimédia, produção |
| Redes sociais | Hub Social é outbox/handoff manual, sem execução automática validada | MARKETING, distribuição |
| WhatsApp | A UI identifica que webhook/envio não estão implementados; não classificar como ligado | SUPPORT, COMMUNITY, atendimento |
| Notion | Cartão existente, backend reporta “A integrar” | Conhecimento e documentação |
| APIs de Canva, Metricool, Make, Meta, TikTok, YouTube, Pinterest, ElevenLabs e Runway | Não aparecem como adapters executáveis nesta integração do Worker; conectores externos noutros contextos não são prova de ligação ao Worker | Design, distribuição, voz, imagem e vídeo |

### 4.2 Limite de automação e origem dos dados

A D1 tinha, no momento da consulta:

- 12 agentes activos.
- 12 módulos de formação em estado `draft`.
- 2 execuções de treino com estado `failed`.
- 13 ferramentas no catálogo: 7 com `enabled=1`, 6 com `enabled=0`.
- Ferramentas desactivadas: `audio.transcribe`, `booking.confirm`, `booking.request.create`, `image.generate`, `messaging.send`, `payment.execute`.
- 8 tarefas `completed`, 2 `failed` e 5 `pending`.
- Zero leads, espaços de cliente, conversas de cliente, marcações, pacotes editoriais e documentos na consulta efectuada.

A contagem de tarefas não demonstra autonomia: é necessário identificar a origem de cada tarefa, runs, agentes executores, aprovação humana, verificação independente, resultado e evidência. Não calcular nem publicar uma percentagem de autonomia a partir de totais agregados sem essa validação.

**Nota de permissão:** a D1 tem grants `enabled=1` para `image.generate` e `audio.transcribe` em alguns agentes, embora ambos os registos do catálogo estejam desactivados e o código os marque como não implementados. O catálogo/desactivação runtime prevalece; a divergência entre grants e catálogo deve ser reconciliada numa correcção segura.

## 5. Matriz de agentes — preservar exactamente os 12

Os 12 registos estão activos; a existência do registo e de uma lista de skills não é certificação operacional. O campo `model_provider/model_id` da tabela de agentes não deve ser confundido com o modelo realmente seleccionado pelo router central.

| Código | Identidade existente | Responsabilidade funcional a consolidar | Estado de apetrechamento observado |
|---|---|---|---|
| MOTHER | IA Mãe | Direcção, decomposição de objectivos, prioridade, encaminhamento, supervisão | Perfil e canal existem; sem fornecedor elegível para execução real |
| SCOUT | Agente de Pesquisa | Ponta de lança: tendências, mercado, concorrência, fontes, qualificação de oportunidades | Instruções exigem fontes/factos vs hipóteses; web.search bloqueado pela política Tavily; janela prevista 07h00–09h00, sem prova de ciclo autónomo bem-sucedido |
| RESEARCH | Agente de Inteligência | Validação independente de fontes, metodologia e viabilidade | Perfil existe; pesquisa externa não executável com as flags actuais |
| ANALYST | Agente Analista | Métricas, validação de dados, avaliação de resultados e QA quantitativo | Perfil existe; formação draft; sem datasets operacionais registados |
| MARKETING | Agente de Marketing | Estratégia de marca, campanha, calendário e plano de distribuição | Perfil genérico; deve ser dono do briefing/estratégia, sem publicação automática |
| CREATOR | Agente de Criação | Copywriting, storytelling, headlines, ganchos, roteiros, legendas, CTA, páginas e mensagens por canal | `copywriting` já consta das skills, mas currículo continua draft; especialização ainda não certificada |
| SALES | Agente Comercial | Qualificação, proposta em rascunho, objecções, follow-up e CRM | Playbook de vendas consta do histórico; não assume compromisso vinculativo nem envio externo |
| SUPPORT | Agente de Atendimento | Recepção, resposta com contexto aprovado, qualificação e escalonamento | Webchat depende de modelo; WhatsApp ainda não implementado |
| COMMUNITY | Agente de Relacionamento | Pós-venda, comunidade, feedback, acompanhamento e retenção | Perfil existente; canais externos não ligados/testados |
| PRODUCER | Agente de Produção | Roteiro, storyboard, briefings audiovisuais, organização de produção | `media.prepare_video` prepara um pacote; o próprio resultado declara `prepared_not_rendered` |
| OPERATIONS | Agente de Operações | Coordenação, prazos, dependências, processos e evidências | Perfil e ferramentas internas existentes; falta validação do fluxo global |
| ADMIN | Agente Administrativo | Documentação, organização administrativa, registos e conformidade | Perfil existente; não realiza pagamentos nem altera permissões sem aprovação |

**Composição sugerida sem criar agentes:** MARKETING assume estratégia e calendário; CREATOR assume copywriting e criação textual; PRODUCER assume narrativa/storyboard e coordenação de produção; ANALYST faz QA/medição independente; SCOUT pesquisa oportunidades; RESEARCH valida evidências; SALES e SUPPORT/COMMUNITY cobrem os vários momentos comerciais; OPERATIONS/ADMIN controlam execução e registo; MOTHER orquestra.

## 6. Nave-Mãe e catálogo de modelos

### 6.1 Canais existentes no código

| Canal | Uso previsto | Policy actual | Elegibilidade em produção |
|---|---|---|---|
| Standard | Pesquisa, texto, síntese, classificação, CRM e tarefas correntes | Gemini `gemini-3.5-flash-lite`; Groq `openai/gpt-oss-20b`; Workers AI `@cf/zai-org/glm-4.7-flash` | Todos inelegíveis: quota/billing/model flags false |
| Advanced | Raciocínio, planeamento, análise complexa, código e trabalho multimédia | Gemini `gemini-3.8-flash`; Groq `openai/gpt-oss-20b`; Workers AI `@cf/zai-org/glm-4.7-flash` | Todos inelegíveis: quota/billing/model flags false |

O código tem ainda um default Workers AI `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, diferente do modelo GLM indicado pela policy de canais. Essa divergência deve ser resolvida antes de qualquer activação.

### 6.2 Identificadores solicitados

| Modelo pretendido | Verificação | Situação no código/runtime |
|---|---|---|
| Gemini 3.5 Flash Lite | ID `gemini-3.5-flash-lite` listado oficialmente | No registry e no canal Standard; quota/data policy por confirmar |
| Gemini 3.8 Flash | ID `gemini-3.8-flash` listado oficialmente | No registry/canal Advanced; quota/data policy por confirmar |
| Gemini 4 Hydrogen | ID `gemini-4-hydrogen` listado oficialmente como Stable | Não registado nem permitido no router actual; handler chama `generateContent` e a allowlist de modelos recusa este ID |
| Groq GPT-OSS 20B | `openai/gpt-oss-20b` suportado oficialmente | No registry; quota e limites da conta não confirmados |
| Groq GPT-OSS 120B | `openai/gpt-oss-120b` suportado oficialmente | Ausente do registry e sem flag de quota individual; não é elegível |
| Workers AI GLM-4.7-Flash | `@cf/zai-org/glm-4.7-flash` existe no catálogo da conta | ID na policy, mas o catálogo da conta apresenta preço por token; sem condição gratuita provada |
| Workers AI Llama 3.3 70B | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` existe no catálogo | É default do registry; catálogo apresenta preço por token e flags estão fechadas |
| FLUX.1 Schnell | `@cf/black-forest-labs/flux-1-schnell` consta no catálogo | Não existe adapter de geração ligado ao catálogo; quota/preço não confirmados |
| Whisper | `@cf/openai/whisper` consta no catálogo | Não existe adapter de transcrição exposto; quota/preço não confirmados |

O endpoint de Gemini usado em `worker/index.js` é `v1beta/models/{model}:generateContent`. A presença do ID Gemini 4 Hydrogen no catálogo não demonstra que o código actual o aceite: a allowlist em `mothership.js` admite apenas 3.5 Flash Lite e 3.8 Flash. A integração desse modelo exige alteração explícita e teste compatível, mantendo o custo fechado até verificação.

O modelo Groq `llama-3.3-70b-versatile` ainda aparece em alguns registos D1 legados, embora Groq tenha anunciado o encerramento em **16 de Agosto de 2026**. O registry já o reconhece como legado e redirecciona a configuração de execução para GPT-OSS 20B; a informação persistida dos agentes deve ser reconciliada com o router central.

### 6.3 IAs de apoio / contingência

Não foram encontrados dois fornecedores secundários independentes registados como backups operacionais. O router actual contém fallback **entre os três fornecedores principais** (Gemini, Groq e Workers AI), apenas para fornecedores configurados, modelos permitidos e quotas gratuitas explicitamente confirmadas. Como nenhuma cadeia é elegível, esse fallback não está activo na prática.

A documentação lista QwenCloud como candidato não integrado, Qwen Chat como avaliação manual e Teamily AI como avaliação manual sem API/connector suportado verificado para este Worker. Não os classificar como backups ligados. O nome e o contrato das duas IAs secundárias pretendidas têm de ser recuperados da decisão histórica antes de se propor qualquer implementação.

## 7. SCOUT, copywriting e produção

- **SCOUT:** o prompt do agente exige factos, hipóteses, fontes e datas; existe caso de treino de pesquisa de mercado. A ferramenta `web.search` precisa de Tavily e está bloqueada por quotas/política gratuita falsas. A escala definida no documento da Fase 10 é 07h00–09h00; cron a cada cinco minutos não significa pesquisa contínua. Não foi encontrada evidência de uma execução autónoma recorrente bem-sucedida nesta consulta.
- **Copywriting:** CREATOR é o candidato correcto dentro dos 12 já existentes porque as skills D1 já incluem `copywriting`. Ainda falta especializar instruções, critérios de qualidade e casos de prática para headlines, storytelling, funis, objecções, CTAs, formatos e adaptação por canal; avaliar e certificar não pode ser substituído pela presença da palavra numa lista de skills.
- **Vídeo:** `media.prepare_video` valida cenas, duração, prompts e especificação, mas devolve estado `prepared_not_rendered`. Não gera vídeo nem prova que Runway/Kling/CapCut estão ligados.
- **Imagem/áudio:** `image.generate` e `audio.transcribe` estão desactivados/não implementados no runtime. Os grants por agente não os tornam operacionais.
- **Voz:** nenhum adapter de voz/locução está registado no Worker. ElevenLabs/Suno não aparecem como integrações executáveis nesta aplicação.

## 8. Matriz de integrações e canais externos

| Serviço/capacidade | Evidência observada | Estado real |
|---|---|---|
| Gemini | Secret binding presente; handler e chamada real no código; flags gratuitas false | CONFIGURADO · BLOQUEADO POR POLÍTICA/QUOTA |
| Groq | Secret binding presente; handler OpenAI-compatible; flags gratuitas false | CONFIGURADO · BLOQUEADO POR POLÍTICA/QUOTA |
| Workers AI | Binding `AI` presente; handler de texto; flags gratuitas false | CONFIGURADO · BLOQUEADO POR POLÍTICA/QUOTA |
| Tavily | Secret binding presente; pesquisa e teste manual guardados por flags false | CONFIGURADO · BLOQUEADO POR POLÍTICA GRATUITA |
| WhatsApp | UI declara webhook/envio não implementados | NÃO OPERACIONAL |
| Notion | UI declara integração a integrar; endpoint reporta configured false | NÃO CONFIGURADO |
| Canva, Metricool, Make, Meta, Instagram, Facebook, TikTok, YouTube, Pinterest | Sem adapter de Worker provado nesta aplicação | NÃO LIGADO AO WORKER |
| ElevenLabs, Suno, Runway, Kling, CapCut | Sem adapter de Worker provado nesta aplicação | NÃO LIGADO AO WORKER |

O Social Hub é um registo/outbox e um fluxo de handoff manual. `Autorizar execução manual` não é publicar. A confirmação de publicação exige referência externa do post e URL pública. Não foram feitos testes nem publicações reais em redes sociais.

## 9. Biblioteca multimédia — critérios de fechamento

Estado actual: **BLOQUEADA**.

Para fechar este módulo, cumprir pela ordem:
1. Export D1 verificável com artefacto descarregado e hash registado.
2. Restauro do export num D1 isolado e comparação de tabelas/contagens.
3. Revisão de custo/overage R2 e confirmação expressa do Fundador antes de activar R2.
4. Activar R2 no Dashboard, criar bucket e validar política de custo.
5. Configurar binding R2 no Worker através de branch e PR; nenhum deploy até autorização específica.
6. Aplicar migration 0025 apenas depois do backup/restauro confirmado e autorização específica para produção.
7. Validar upload, MIME/assinatura, tamanho, SHA-256, idempotência, propriedade, auditoria, leitura, reprodução, quarentena, remoção e recuperação.
8. Testar também falhas parciais D1/R2 e confirmar ausência de objectos órfãos/metadados sem ficheiro.
9. Só depois mostrar `storage_ready=true` e marcar o módulo FECHADO E VALIDADO.

A existência de uma franquia gratuita não é garantia de custo máximo zero se houver overage. Até haver controlo suficiente de custos, R2 permanece desligado.

## 10. Sequência de fechamento após este inventário

1. **Inspecção autenticada e visual:** desbloquear sessão de browser para validar a UI, controlos, responsividade, acessibilidade e erros no fluxo real. A inspeção não foi concluída nesta fase.
2. **Fechar a base de governação sem migrar produção:** especificar fontes de verdade, estados, aprovações e critérios por módulo.
3. **Corrigir dependências já identificadas em branch:** reconciliar registry/model map e nomes legados; fechar gaps de UI/API; não introduzir duplicações.
4. **Treinar os 12 agentes:** aprofundar currículos e rubricas existentes, começando por SCOUT/RESEARCH, CREATOR e SALES, com fornecedor elegível apenas quando 0 USD estiver demonstrado.
5. **Fechar módulos independentes por fluxo:** memória/documentos, CRM, editorial, salas e segurança antes de declarar integração completa.
6. **Pipelines:** migration 0024 só depois de backup/restore e autorização; testar pipeline ponta a ponta com tarefas reais e agentes elegíveis.
7. **Integrações externas:** só depois do fechamento funcional; inventariar e testar cada API, autenticação, permissões, quota, consumidor e saída.
8. **Biblioteca multimédia:** seguir os nove critérios da secção anterior.
9. **Testes integrados:** login/MFA, cada aba, os 12 agentes, router, ferramentas, persistência, permissões, falhas, recuperação e evidência.
10. **Certificação:** cada aba só muda para FECHADA E VALIDADA depois de testes autenticados, evidência de dados/API, permissões, ligações, tratamento de erros e aceitação funcional.

## 11. Registo de segurança desta auditoria

- Nenhuma alteração foi feita em D1.
- Nenhuma migration foi aplicada.
- R2 não foi activado; nenhum bucket criado.
- Nenhum secret foi lido ou exposto.
- Nenhuma chamada de inferência Gemini, Groq ou Workers AI foi efectuada.
- Nenhuma consulta Tavily foi efectuada.
- Nenhum envio WhatsApp/email, contacto de lead, publicação social, pagamento ou compromisso comercial foi executado.
- Nenhuma alteração em produção foi publicada por esta auditoria.
- A única alteração desta entrega é este ficheiro documental numa branch isolada.

## 12. Referências de código e fontes

- `admin.html` — shell, navegação, formulários, controlos e UI.
- `worker/index.js` — API, permissões, ferramentas, provider adapters, treino e dispatcher.
- `worker/mothership.js` — canais Standard/Advanced, allowlists e política de fornecedor.
- `worker/media.js` e `worker/media-assets.js` — gates multimédia e biblioteca.
- `wrangler.toml` — bindings, variáveis e defaults fail-closed.
- `migrations/0022_public_repository_read_tool.sql`
- `migrations/0023_provider_usage_daily_telemetry.sql`
- `migrations/0024_reusable_production_pipelines.sql`
- `migrations/0025_owned_media_assets.sql`
- `docs/operating-model/phase-10-agent-schedules.md`
- `docs/operating-model/phase-11-model-routing-tools-automation.md`
- [Groq — Model Deprecations](https://console.groq.com/docs/deprecations)
- [Groq — Tool Use Model Support](https://console.groq.com/docs/tool-use/overview)
- [Google — Gemini API model support](https://firebase.google.com/docs/ai-logic/models)
- [Google Cloud — Gemini model versions and lifecycle](https://docs.cloud.google.com/gemini/platform/models/model-versions)
- [Cloudflare — Workers AI models](https://developers.cloudflare.com/workers-ai/models/)
- [Cloudflare — R2 Pricing](https://developers.cloudflare.com/r2/pricing/)

---

**Conclusão da Fase 1:** o inventário da aplicação, dos 16 separadores, dos 12 agentes, das dependências de D1/Cloudflare e das políticas de modelos foi registado. A certificação visual e interactiva fica explicitamente pendente; nenhuma página foi marcada como fechada apenas por existir no código ou passar CI.
