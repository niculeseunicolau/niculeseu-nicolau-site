# Pechoty Entertainment — Inventário e Matriz de Fechamento da Plataforma

**Data da verificação:** 16 de Dezembro de 2026  
**Branch de trabalho:** `docs/production-state-sync-20261216`  
**Base verificada:** `main`, snapshot de produção às 19:01 UTC em 16-12-2026  
**Âmbito:** inventário de leitura, consolidação e critérios de aceitação.  
**Natureza desta entrega:** sincronização documental após as PRs #72 e #73; os parsers de fornecedores e a rota `/health` foram corrigidos e publicados. Esta actualização documental não altera D1, secrets, quotas ou R2.

## 1. Resultado executivo

As PRs #72 (descodificação segura de respostas de IA), #73 (readiness da rota `/health`), #74/#75 (sincronização documental) e #76 (teste do canal correcto de IA) estão integradas na `main`. A CI de todas as PRs terminou em sucesso; o Pages publicou automaticamente o commit mais recente.

A aplicação privada possui **16 páginas internas** numa única shell administrativa, implementada sobretudo em `admin.html`, com backend no Worker e persistência em D1. A página pública existe em `index.html`; login, convite/MFA e recuperação de palavra-passe são fluxos de acesso, não páginas funcionais adicionais.

**Não há nesta verificação nenhuma página certificada como FECHADA E VALIDADA.** A fonte estática e os testes de CI não substituem a navegação autenticada, o teste funcional de cada controlo e os percursos de ponta a ponta. A sessão de browser disponível devolveu `No SW`; por isso, a inspecção visual interactiva não foi concluída e não é apresentada como realizada.

### 1.1 Produção confirmada

| Elemento | Evidência observada | Estado |
|---|---|---|
| Branch principal | `main`, commit `f9b26f61e83b3f79ea88bdae0439efd01e474b77` | Confirmado |
| GitHub Actions | PR #73 run `49878327351`, PR #74 run `49878890947` e PR #76 run `49879659813`, conclusão `success` | Confirmado |
| Worker | `niculeseu-company-api`, versão 179, ID `46ddb632-bc37-48ce-b7e0-6619143b5888`, deployment `d1594c7e-b730-4118-8760-4210ee86334b`, 100% do tráfego | Confirmado |
| Pages | Projecto `niculeseu-nicolau-site`, deploy automático da branch `main`; último deploy verificado concluiu `success` | Confirmado |
| D1 | `niculeseu-company-crm`, ID `fb7a2b4b-5b92-4d2c-8eb5-4b2f875bfa77`, 60 tabelas | Confirmado |
| Agentes | 12 registos activos e 12 códigos distintos | Confirmado |
| Operação D1 | 15 tarefas (8 concluídas, 2 falhadas, 5 pendentes), 59 eventos, 0 leads | Confirmado |
| Pipelines | 5 templates activos; migrations 0024 e tabelas presentes | Confirmado |
| Migrations | Ledger de produção aplicado até `0027_provider_resilience` | Confirmado |
| Health | `/health` devolve `status=ok`; fases 21–27 `ready` | Confirmado |
| Fornecedores IA | `configured_ai_providers=0`; bloqueio por política de quota gratuita | Bloqueado |
| R2 | API devolve 403 / código 10042; binding `MEDIA_BUCKET` ausente | Bloqueado |
| Biblioteca D1 | Tabelas 0025/0026 presentes; 0 assets | Schema pronto; armazenamento bloqueado |
| Backup | Export SQL concluído, mas não descarregado nem restaurado | **Não certificado para recuperação** |

As consultas D1 desta auditoria foram de leitura (`changed_db=false`, `rows_written=0`). As migrations 0022–0027 já tinham timestamps de aplicação em produção às 18:46 UTC, antes desta execução; não foram aplicadas por esta auditoria.

### 1.2 Divergência documental encontrada

O `README.md` tinha IDs de deployment e estados de migrations desactualizados. Esta branch corrige a referência para o deployment Pages `099bd2ec…`, Worker versão 177 e ledger D1 até 0027; a alteração será publicada após CI e merge.

## 2. Estado real das migrations

O ledger de produção contém migrations até `0027_provider_resilience`. As seis migrations finais estão aplicadas e as respectivas tabelas foram consultadas directamente:

| Migration | Objectivo | Evidência de produção | Estado |
|---|---|---|---|
| `0022_public_repository_read_tool.sql` | Ferramenta limitada `repo.read_file` e grants | Catálogo activo e 6 grants | Aplicada |
| `0023_provider_usage_daily_telemetry.sql` | Telemetria diária de modelos | Tabela `provider_usage_daily`; 0 linhas até agora | Aplicada |
| `0024_reusable_production_pipelines.sql` | Templates e execuções de pipelines | 3 tabelas e 5 templates activos | Aplicada |
| `0025_owned_media_assets.sql` | Registo privado `media_assets` | Tabela presente; 0 assets | Aplicada |
| `0026_unified_media_library.sql` | Biblioteca, uploads multipart, análises, rascunhos e ligações | 5 tabelas presentes | Aplicada |
| `0027_provider_resilience.sql` | Saúde persistente e circuit breaker | `provider_health` presente; 0 eventos | Aplicada |

Não reaplicar migrations antigas nem inferir a ordem dos dois ficheiros históricos `0003`. A D1 de preview/restore-test não é uma cópia restaurada da produção.

**Backup:** a exportação SQL de produção foi concluída pela Cloudflare depois da aplicação das migrations 0022–0027. O URL temporário foi emitido, mas o ficheiro não foi descarregado e restaurado numa D1 isolada. Por isso, a exportação está gerada, mas a recuperação ainda não está certificada. Não fazer alterações destrutivas ou reestruturações de dados até obter um ficheiro recuperável e comparar esquema e contagens após restauro.

## 3. Inventário exacto da interface

A ordem abaixo reproduz os grupos e botões da navegação em `admin.html`. A coluna de agente identifica responsabilidades candidatas baseadas nos 12 agentes existentes; não significa que exista uma atribuição exclusiva codificada por página.

| Ordem | Página / rota interna | Finalidade e elementos observados | APIs principais identificadas | Responsabilidade candidata | Estado de fechamento |
|---:|---|---|---|---|---|
| 1 | **Visão geral** — `overview` | Centro de comando; pipeline comercial, princípios, actividade, aprovações do Fundador; actualizar | `/api/admin/overview`, `/api/admin/events`, `/api/admin/approvals`, `/api/admin/metrics/autonomy` | MOTHER, ANALYST, OPERATIONS | **EM TESTES** — dados e API existem; falta navegação autenticada e validação dos números mostrados contra a fonte |
| 2 | **Conversar com IA Mãe** — `chat` | Chat, escolha do canal Standard/Advanced, histórico, nova conversa e envio | `/api/admin/ai/chat` | MOTHER | **BLOQUEADA** — todos os fornecedores permanecem inelegíveis pela política de quota gratuita; não houve chamada real nesta verificação |
| 3 | **Nave-mãe · Canais IA** — `mothership` | Estado dos canais, matriz agente/canal, matriz agente/ferramenta, uso de modelos e regras de encaminhamento | `/api/admin/mothership` | MOTHER, OPERATIONS, ANALYST | **BLOQUEADA** — migrations e telemetria estão prontas; nenhum fornecedor é elegível porque billing/quota/data-policy permanecem por confirmar |
| 4 | **Equipa de agentes** — `agents` | Lista dos 12 agentes e respectivas configurações; actualizar | `/api/admin/agents` | OPERATIONS, MOTHER | **EM TESTES** — 12 registos activos confirmados na D1; falta provar a experiência autenticada e a competência individual em execução |
| 5 | **Salas virtuais** — `departments` | Equipas/agentes, produtividade, fila/bloqueios/evidências, aprovações, actividade e mensagens internas; centro de quotas | `/api/admin/department-messages`, `/api/admin/approvals`, `/api/admin/events`, `/api/admin/tasks`, `/api/admin/metrics/autonomy`, `/api/admin/mothership` | OPERATIONS, MOTHER, ADMIN | **EM TESTES** — persistência e permissões requerem teste de envio/leitura entre agentes; consumo/quotas não pode apresentar estimativas como valores reais |
| 6 | **Memória empresarial** — `knowledge` | Base de conhecimento, memória operacional, rascunhos, revisão, histórico e proveniência | `/api/admin/knowledge`, `/api/admin/memory` | MOTHER, RESEARCH, ADMIN, OPERATIONS | **EM TESTES** — migrations 0011 e 0018/19 aplicadas conforme ledger; falta testar criação, aprovação, indexação, controlo de acesso e recuperação |
| 7 | **Tarefas e execução** — `tasks` | Distribuição de objectivo pela IA Mãe, criação manual, fila, dependências, retry/revisão e fluxos reutilizáveis | `/api/admin/orchestrate`, `/api/admin/tasks`, `/api/admin/pipelines`, `/api/admin/approvals` | MOTHER, OPERATIONS, agentes atribuídos | **EM TESTES** — migration 0024 aplicada e cinco templates activos; execução autónoma continua bloqueada pela ausência de fornecedor elegível |
| 8 | **Documentos gerados** — `documents` | Lista, abertura e pré-visualização de artefactos | `/api/admin/documents` | ADMIN, CREATOR, PRODUCER, OPERATIONS | **EM TESTES** — endpoint e migration 0018 existem; tabela `documents` tinha zero registos na consulta; falta percurso real de criação/abertura |
| 9 | **Biblioteca multimédia** — `media` | Upload, lista, pré-visualização/reprodução e remoção auditada de imagens/áudio | `/api/admin/media-assets` | PRODUCER, CREATOR, ADMIN | **BLOQUEADA** — D1 0025/0026 aplicadas e tabelas prontas; R2 desactivado/403 e binding ausente impedem armazenamento e upload |
| 10 | **CRM e leads** — `leads` | Lista e pesquisa/filtro de leads, estado comercial | `/api/admin/leads`; ferramentas `crm.lead.read` e `crm.lead.create` | SCOUT (identificação), SALES (qualificação), ANALYST (métricas) | **EM TESTES** — catálogo dá grants de leitura/criação a papéis definidos; D1 tinha zero leads; falta provar criação, origem, deduplicação e ciclo de actualização |
| 11 | **Conteúdo e campanhas** — `editorial` | Pacote editorial com canal, audiência, objectivo, gancho, guião, legenda, prompts, fontes, tráfego pago e pedido de aprovação | `/api/admin/editorial-packages`, `/api/admin/approvals` | MARKETING, CREATOR, PRODUCER, ANALYST | **EM TESTES** — schema operacional 0019 existe; tabela tinha zero pacotes; não existe prova de geração multiformato, revisão e handoff completo |
| 12 | **Hub Social** — `socialhub` | Preparar despacho, seleccionar canais, lista de provedores e fila por rede; registo manual do resultado | `/api/admin/social-hub`, `/api/admin/social-hub/jobs` | MARKETING, ADMIN, ANALYST | **BLOQUEADA** para publicação automática — migration 0020 suporta outbox e handoff manual; não prova autenticação oficial, agendamento externo ou publicação em rede |
| 13 | **Integrações** — `integrations` | Cartões e estado para Gemini, Groq, Z.AI, Workers AI, Tavily, WhatsApp e Notion; teste de ligação onde existe adaptador | `/api/admin/integrations`, `/api/admin/integrations/test` | OPERATIONS, MOTHER | **BLOQUEADA** — Gemini/Groq sem quota gratuita confirmada, Z.AI sem `ZAI_API_KEY`, Workers AI sem política de custo confirmada; WhatsApp não tem webhook/envio implementados e Notion está “A integrar” |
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
| Provider de texto | Gemini e Groq têm secrets; Workers AI tem binding; Z.AI está sem `ZAI_API_KEY`. Billing/quota/data-policy não confirmados; 0 fornecedores elegíveis | Chat, MOTHER, orquestração, treino, atendimento, execução de agentes |
| Pesquisa web | Tavily com secret binding presente, mas `TAVILY_FREE_QUOTA_CONFIRMED=false` e `TAVILY_PAID_OVERAGE_DISABLED=false`; handler falha fechado | SCOUT, RESEARCH, CRM/prospecção |
| Pipeline reutilizável | Migration 0024 aplicada; 5 templates activos e tabelas presentes; sem execuções registadas | Tarefas e execução, produção, campanhas, serviço comercial |
| Telemetria de provider | Migration 0023 aplicada; tabela presente, ainda sem linhas de utilização | Nave-Mãe, quotas e relatórios de uso |
| Repository read tool | Migration 0022 aplicada; ferramenta activa e 6 grants presentes | SCOUT/RESEARCH/MOTHER e ferramenta interna de leitura |
| Biblioteca privada | Migrations 0025/0026 e tabelas presentes; R2 e binding ausentes | Biblioteca multimédia, produção |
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
- 15 tarefas: 8 `completed`, 2 `failed` e 5 `pending`.
- 59 eventos operacionais.
- Zero leads e zero assets multimédia; 5 templates de pipeline activos. A ausência de registos não prova que o fluxo funcional foi validado.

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
| Standard | Pesquisa, texto, síntese, classificação, CRM e tarefas correntes | Gemini `gemini-3.5-flash-lite`; Groq `openai/gpt-oss-20b`; Z.AI `glm-4.7-flash`; Workers AI `@cf/zai-org/glm-4.7-flash` | Todos inelegíveis: quota/billing/model flags false; Z.AI sem secret |
| Advanced | Raciocínio, planeamento, análise complexa, código e trabalho multimédia | Gemini `gemini-3.8-flash`; Groq `openai/gpt-oss-20b`; Z.AI `glm-4.5-flash`; Workers AI `@cf/zai-org/glm-4.7-flash` | Todos inelegíveis: quota/billing/model flags false; Z.AI sem secret |

O registry mantém `@cf/meta/llama-3.3-70b-instruct-fp8-fast` como fallback default, mas a policy activa dos canais Standard/Advanced selecciona explicitamente `@cf/zai-org/glm-4.7-flash`. O fallback Llama não é o modelo seleccionado enquanto a policy de canal estiver presente; ambos continuam inelegíveis até quota e billing gratuitos serem confirmados.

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

A ordem de fornecedor pretendida é Gemini → Groq → Z.AI, com Workers AI como reserva adicional no router actual. A última IA suplente dedicada ainda não está identificada/configurada. O fallback só pode operar com secret, modelo permitido, billing gratuito e quota do modelo confirmados. Actualmente nenhum fornecedor está elegível; Z.AI tem flags de gratuitidade mas não possui `ZAI_API_KEY`.

## 7. SCOUT, copywriting e produção

- **SCOUT:** o prompt do agente exige factos, hipóteses, fontes e datas; existe caso de treino de pesquisa de mercado. A ferramenta `web.search` precisa de Tavily e está bloqueada por quotas/política gratuita falsas. A escala definida no documento da Fase 10 é 07h00–09h00; cron a cada cinco minutos não significa pesquisa contínua. Não foi encontrada evidência de uma execução autónoma recorrente bem-sucedida nesta consulta.
- **Copywriting:** CREATOR é o candidato correcto dentro dos 12 já existentes porque as skills D1 já incluem `copywriting`. Ainda falta especializar instruções, critérios de qualidade e casos de prática para headlines, storytelling, funis, objecções, CTAs, formatos e adaptação por canal; avaliar e certificar não pode ser substituído pela presença da palavra numa lista de skills.
- **Vídeo:** `media.prepare_video` valida cenas, duração, prompts e especificação, mas devolve estado `prepared_not_rendered`. Não gera vídeo nem prova que Runway/Kling/CapCut estão ligados.
- **Imagem/áudio:** `image.generate` e `audio.transcribe` estão desactivados/não implementados no runtime. Os grants por agente não os tornam operacionais.
- **Voz:** nenhum adapter de voz/locução está registado no Worker. ElevenLabs/Suno não aparecem como integrações executáveis nesta aplicação.

## 8. Matriz de integrações e canais externos

| Serviço/capacidade | Evidência observada | Estado real |
|---|---|---|
| Gemini | Secret binding presente; modelo Advanced `gemini-3.8-flash`; billing unknown, quota false e aceitação da política de dados false | CONFIGURADO · BLOQUEADO POR POLÍTICA/QUOTA |
| Groq | Secret binding presente; modelo GPT-OSS 20B no registry; billing unknown e quota false | CONFIGURADO · BLOQUEADO POR POLÍTICA/QUOTA |
| Z.AI | Flags gratuitas true e modelos definidos; `ZAI_API_KEY` ausente | NÃO CONFIGURADO · SEM CHAMADA REAL |
| Workers AI | Binding `AI` presente; quota gratuita e ausência de overage false | CONFIGURADO · BLOQUEADO POR POLÍTICA/QUOTA |
| Tavily | Secret binding presente; pesquisa e teste manual guardados por flags false | CONFIGURADO · BLOQUEADO POR POLÍTICA GRATUITA |
| WhatsApp | UI declara webhook/envio não implementados | NÃO OPERACIONAL |
| Notion | UI declara integração a integrar; endpoint reporta configured false | NÃO CONFIGURADO |
| Canva, Metricool, Make, Meta, Instagram, Facebook, TikTok, YouTube, Pinterest | Sem adapter de Worker provado nesta aplicação | NÃO LIGADO AO WORKER |
| ElevenLabs, Suno, Runway, Kling, CapCut | Sem adapter de Worker provado nesta aplicação | NÃO LIGADO AO WORKER |

O Social Hub é um registo/outbox e um fluxo de handoff manual. `Autorizar execução manual` não é publicar. A confirmação de publicação exige referência externa do post e URL pública. Não foram feitos testes nem publicações reais em redes sociais.

## 9. Biblioteca multimédia — critérios de fechamento

Estado actual: **BLOQUEADA POR ARMAZENAMENTO**. As migrations 0025/0026 e tabelas D1 estão aplicadas; R2 continua desactivado e sem binding.

Para fechar este módulo, cumprir pela ordem:
1. Descarregar o export SQL já gerado, conservar o ficheiro e calcular SHA-256.
2. Restaurar o export numa D1 isolada e comparar esquema/contagens com produção.
3. Obter aprovação expressa do Fundador para activar a subscrição R2, pois a franquia gratuita não impede overage.
4. Activar R2, criar bucket privado e definir limites de armazenamento/uso no Worker.
5. Configurar binding `MEDIA_BUCKET` e secrets S3 apenas por branch/PR; nunca expor credenciais.
6. Validar upload, MIME/assinatura, tamanho, SHA-256, idempotência, propriedade, auditoria, leitura, reprodução, quarentena, remoção e recuperação.
7. Testar falhas parciais D1/R2 e confirmar ausência de objectos órfãos/metadados sem ficheiro.
8. Só depois mostrar `storage_ready=true` e marcar o módulo FECHADO E VALIDADO.

A existência de uma franquia gratuita não é garantia de custo máximo zero se houver overage. Até haver controlo suficiente de custos, R2 permanece desligado.

## 10. Sequência de fechamento após este inventário

1. **Inspecção autenticada e visual:** desbloquear sessão de browser para validar a UI, controlos, responsividade, acessibilidade e erros no fluxo real. A inspeção não foi concluída nesta fase.
2. **Consolidar a governação após as migrations 0022–0027:** confirmar fontes de verdade, estados, aprovações e critérios por módulo; não reabrir migrations já aplicadas.
3. **Corrigir dependências já identificadas em branch:** reconciliar registry/model map e nomes legados; fechar gaps de UI/API; não introduzir duplicações.
4. **Treinar os 12 agentes:** aprofundar currículos e rubricas existentes, começando por SCOUT/RESEARCH, CREATOR e SALES, com fornecedor elegível apenas quando 0 USD estiver demonstrado.
5. **Fechar módulos independentes por fluxo:** memória/documentos, CRM, editorial, salas e segurança antes de declarar integração completa.
6. **Pipelines:** migration 0024 aplicada e cinco templates activos; testar pipeline ponta a ponta quando existir fornecedor elegível, sem executar publicação ou compromisso externo.
7. **Integrações externas:** só depois do fechamento funcional; inventariar e testar cada API, autenticação, permissões, quota, consumidor e saída.
8. **Biblioteca multimédia:** seguir os nove critérios da secção anterior.
9. **Testes integrados:** login/MFA, cada aba, os 12 agentes, router, ferramentas, persistência, permissões, falhas, recuperação e evidência.
10. **Certificação:** cada aba só muda para FECHADA E VALIDADA depois de testes autenticados, evidência de dados/API, permissões, ligações, tratamento de erros e aceitação funcional.

## 11. Registo de segurança desta auditoria

- Nenhuma escrita D1 foi efectuada nesta execução; as migrations 0022–0027 já estavam aplicadas antes desta auditoria.
- R2 não foi activado e nenhum bucket foi criado.
- Nenhum secret foi lido ou exposto; os bindings foram preservados durante os uploads do Worker.
- Nenhuma chamada de inferência Gemini, Groq, Z.AI ou Workers AI foi efectuada.
- O endpoint `/health` foi consultado e confirmou as fases 21–27 prontas, com bloqueios explícitos de IA e R2.
- O código de descodificação de respostas, readiness das fases 21–27 e teste de integração com canal ADVANCED por defeito estão no Worker versão 179, publicado pelo GitHub integration; o health endpoint foi consultado e devolveu `status=ok`.
- Nenhuma consulta Tavily, mensagem WhatsApp/email, contacto de lead, publicação social, pagamento ou compromisso comercial foi executado.
- A exportação SQL foi gerada, mas ainda não foi descarregada/restaurada; backup não certificado para recuperação.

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
- `migrations/0026_unified_media_library.sql`
- `migrations/0027_provider_resilience.sql`
- `tests/provider-decoding.runtime.test.mjs`
- `tests/test_phase24_health_readiness.py`
- `docs/operating-model/phase-10-agent-schedules.md`
- `docs/operating-model/phase-11-model-routing-tools-automation.md`
- [Groq — Model Deprecations](https://console.groq.com/docs/deprecations)
- [Groq — Tool Use Model Support](https://console.groq.com/docs/tool-use/overview)
- [Google — Gemini API model support](https://firebase.google.com/docs/ai-logic/models)
- [Google Cloud — Gemini model versions and lifecycle](https://docs.cloud.google.com/gemini/platform/models/model-versions)
- [Cloudflare — Workers AI models](https://developers.cloudflare.com/workers-ai/models/)
- [Cloudflare — R2 Pricing](https://developers.cloudflare.com/r2/pricing/)

---

**Conclusão desta actualização:** o inventário reflecte o estado de produção após as PRs #72 e #73, incluindo migrations 0022–0027, Worker 177, Pages publicado e readiness real. A certificação visual/interactiva, a recuperação comprovada do backup, a activação segura de R2, as chamadas reais de fornecedores e os fluxos externos continuam pendentes; nenhuma página foi marcada como fechada apenas por existir no código ou passar CI.
