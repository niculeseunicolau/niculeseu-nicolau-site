# Pechoty Entertainment — Inventário e Matriz de Fechamento da Plataforma

**Data da verificação:** 16 de Dezembro de 2026
**Branch de trabalho:** `docs/production-state-sync-20261216`
**Base verificada:** `main`, snapshot de produção às 19:01 UTC em 16-12-2026
**Âmbito:** inventário de leitura, consolidação e critérios de aceitação.
**Natureza desta entrega:** sincronização documental após as PRs #72 e #73; os parsers de fornecedores e a rota `/health` foram corrigidos e publicados. Esta actualização documental não altera D1, secrets, quotas ou R2.

> **Aviso de actualidade:** as secções 1–5 e os valores de produção associados são um snapshot histórico de 16-12-2026. Não foram revalidados em 21-12-2026. As secções 6–11 e, sobretudo, a secção 15 contêm a reconciliação mais recente do código local e prevalecem quando exista conflito. Não usar o snapshot histórico para inferir o estado actual de produção.

## 1. Resultado executivo — snapshot histórico de 16-12-2026

As PRs #72 (descodificação segura de respostas de IA), #73 (readiness da rota `/health`), #74/#75 (sincronização documental) e #76 (teste do canal correcto de IA) estão integradas na `main`. A CI de todas as PRs terminou em sucesso; o Pages publicou automaticamente o commit mais recente.

A aplicação privada possui **16 páginas internas** numa única shell administrativa, implementada sobretudo em `admin.html`, com backend no Worker e persistência em D1. A página pública existe em `index.html`; login, convite/MFA e recuperação de palavra-passe são fluxos de acesso, não páginas funcionais adicionais.

**Não há nesta verificação nenhuma página certificada como FECHADA E VALIDADA.** A fonte estática e os testes de CI não substituem a navegação autenticada, o teste funcional de cada controlo e os percursos de ponta a ponta. A sessão de browser disponível devolveu `No SW`; por isso, a inspecção visual interactiva não foi concluída e não é apresentada como realizada.

### 1.1 Produção confirmada em 16-12-2026 (histórico)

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

### 1.2 Divergência documental encontrada em 16-12-2026 (histórico)

O `README.md` tinha IDs de deployment e estados de migrations desactualizados. Esta branch corrige a referência para o deployment Pages `099bd2ec…`, Worker versão 177 e ledger D1 até 0027; a alteração será publicada após CI e merge.

## 2. Estado das migrations — snapshot de 16-12-2026

No snapshot de 16-12-2026, o ledger de produção continha migrations até `0027_provider_resilience`. A situação das migrations 0044–0046 está reconciliada na secção 15 e não foi confirmada em produção. As seis migrations finais estão aplicadas e as respectivas tabelas foram consultadas directamente:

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
| 4 | **Equipa de agentes** — `agents` | Lista dos 12 agentes e respectivas configurações; actualizar | `/api/admin/agents` | OPERATIONS, MOTHER | **PARCIAL · 12+1 SEGREGADOS** — 12 agentes empresariais e FOUNDER_ADVISOR pessoal são tratados separadamente no código; falta prova autenticada de execução individual com provider elegível |
| 5 | **Salas virtuais** — `departments` | Equipas/agentes, produtividade, fila/bloqueios/evidências, aprovações, actividade e mensagens internas; centro de quotas | `/api/admin/department-messages`, `/api/admin/approvals`, `/api/admin/events`, `/api/admin/tasks`, `/api/admin/metrics/autonomy`, `/api/admin/mothership` | OPERATIONS, MOTHER, ADMIN | **EM TESTES** — persistência e permissões requerem teste de envio/leitura entre agentes; consumo/quotas não pode apresentar estimativas como valores reais |
| 6 | **Memória empresarial** — `knowledge` | Base de conhecimento, memória operacional, rascunhos, revisão, histórico e proveniência | `/api/admin/knowledge`, `/api/admin/memory` | MOTHER, RESEARCH, ADMIN, OPERATIONS | **EM TESTES** — migrations 0011 e 0018/19 aplicadas conforme ledger; falta testar criação, aprovação, indexação, controlo de acesso e recuperação |
| 7 | **Tarefas e execução** — `tasks` | Distribuição de objectivo pela IA Mãe, criação manual, fila, dependências, retry/revisão e fluxos reutilizáveis | `/api/admin/orchestrate`, `/api/admin/tasks`, `/api/admin/pipelines`, `/api/admin/approvals` | MOTHER, OPERATIONS, agentes atribuídos | **EM TESTES** — migration 0024 aplicada e cinco templates activos; execução autónoma continua bloqueada pela ausência de fornecedor elegível |
| 8 | **Documentos gerados** — `documents` | Lista, abertura e pré-visualização de artefactos | `/api/admin/documents` | ADMIN, CREATOR, PRODUCER, OPERATIONS | **EM TESTES** — endpoint e migration 0018 existem; tabela `documents` tinha zero registos na consulta; falta percurso real de criação/abertura |
| 9 | **Biblioteca multimédia** — `media` | Upload, lista, pré-visualização/reprodução e remoção auditada de imagens/áudio | `/api/admin/media-assets` | PRODUCER, CREATOR, ADMIN | **BLOQUEADA · B2 FAIL-CLOSED** — biblioteca e adaptador B2 existem; migration 0045 e atestação de consumo total da conta pendentes; diagnóstico read-only não valida escrita; uploads/locuções permanecem bloqueados |
| 10 | **CRM e leads** — `leads` | Lista e pesquisa/filtro de leads, estado comercial | `/api/admin/leads`; ferramentas `crm.lead.read` e `crm.lead.create` | SCOUT (identificação), SALES (qualificação), ANALYST (métricas) | **PARCIAL · DEDUPE LOCAL IMPLEMENTADA** — criação Website/SALES usa inserção condicional por email+serviço e janela de retenção; faltam testes autenticados de ciclo CRM completo, origem/atribuição, estados e validação com utilizadores |
| 11 | **Conteúdo e campanhas** — `editorial` | Pacote editorial com canal, audiência, objectivo, gancho, guião, legenda, prompts, fontes, tráfego pago e pedido de aprovação | `/api/admin/editorial-packages`, `/api/admin/approvals` | MARKETING, CREATOR, PRODUCER, ANALYST | **EM TESTES** — schema operacional 0019 existe; tabela tinha zero pacotes; não existe prova de geração multiformato, revisão e handoff completo |
| 12 | **Hub Social** — `socialhub` | Preparar despacho, seleccionar canais, lista de provedores e fila por rede; registo manual do resultado | `/api/admin/social-hub`, `/api/admin/social-hub/jobs` | MARKETING, ADMIN, ANALYST | **BLOQUEADA** para publicação automática — migration 0020 suporta outbox e handoff manual; não prova autenticação oficial, agendamento externo ou publicação em rede |
| 13 | **Integrações** — `integrations` | Estado de fornecedores, pesquisa e pré-visualização Notion read-only, webhook WhatsApp inbound com revisão humana e gates de custos | `/api/admin/integrations`, `/api/admin/integrations/test`, `/api/admin/integrations/notion/*`, `/api/webhooks/whatsapp` | OPERATIONS, MOTHER | **PARCIAL · PRODUÇÃO NÃO CERTIFICADA** — código local existe; Notion depende de Secret/acesso real; WhatsApp depende de migration 0044, Secrets e canal verificado; fornecedores dependem de quota/billing reais |
| 14 | **Formação dos agentes** — `training` | Currículos, casos práticos, treino e avaliação independente | `/api/admin/training`, `/api/admin/agents` | OPERATIONS, ANALYST, agente treinado e avaliador independente | **BLOQUEADA POR PROVIDER** — currículos dos 12 agentes empresariais e percurso pessoal existem; módulos continuam em `draft` até exercícios e avaliação independente; sem provider gratuito elegível não se declara formação operacional |
| 15 | **Atendimento e marcações** — `customers` | Espaços de cliente, serviços, horários, webchat, pedidos de marcação e caixa de entrada/resposta | `/api/admin/customer-workspaces`, `/api/admin/department-messages` (mensagens internas), endpoints de atendimento/webchat/appointments no Worker | SUPPORT, COMMUNITY, SALES, ADMIN | **PARCIAL · PRODUÇÃO PENDENTE** — webchat depende de modelo elegível; webhook WhatsApp inbound existe localmente mas aguarda migration 0044, Secrets e canal Meta verificado; envio externo continua desactivado |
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
| Provider de texto | Snapshot histórico de 16-12-2026: Gemini/Groq com secret, Workers AI com binding e Z.AI sem `ZAI_API_KEY`; estado actual dos Secrets não foi revalidado. Groq foi entretanto removido; as flags de execução Gemini/Z.AI estão agora em `false/unknown` e nenhum provider está elegível sem confirmação de quota/billing/overage | Chat, MOTHER, orquestração, treino, atendimento, execução de agentes |
| Pesquisa web | Search/Extract tentam primeiro o modo keyless documentado, sem API key e dentro de fair-use; a chave de conta só pode ser usada como fallback após quota gratuita e bloqueio de overage confirmados | SCOUT, RESEARCH, CRM/prospecção |
| Pipeline reutilizável | Migration 0024 aplicada; 5 templates activos e tabelas presentes; sem execuções registadas | Tarefas e execução, produção, campanhas, serviço comercial |
| Telemetria de provider | Migration 0023 aplicada; tabela presente, ainda sem linhas de utilização | Nave-Mãe, quotas e relatórios de uso |
| Repository read tool | Migration 0022 aplicada; ferramenta activa e 6 grants presentes | SCOUT/RESEARCH/MOTHER e ferramenta interna de leitura |
| Biblioteca privada | Migrations 0025/0026 e tabelas presentes; R2 e binding ausentes | Biblioteca multimédia, produção |
| Redes sociais | Hub Social é outbox/handoff manual, sem execução automática validada | MARKETING, distribuição |
| WhatsApp | Webhook inbound assinado e fila de revisão humana no código local; migration 0044 e Secrets não certificados em produção; sem envio | SUPPORT, COMMUNITY, atendimento |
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
| SUPPORT | Agente de Atendimento | Recepção, resposta com contexto aprovado, qualificação e escalonamento | Webchat depende de modelo elegível; WhatsApp inbound local aguarda activação e verificação em produção; sem envio |
| COMMUNITY | Agente de Relacionamento | Pós-venda, comunidade, feedback, acompanhamento e retenção | Perfil existente; canais externos não ligados/testados |
| PRODUCER | Agente de Produção | Roteiro, storyboard, briefings audiovisuais, organização de produção | `media.prepare_video` prepara um pacote; o próprio resultado declara `prepared_not_rendered` |
| OPERATIONS | Agente de Operações | Coordenação, prazos, dependências, processos e evidências | Perfil e ferramentas internas existentes; falta validação do fluxo global |
| ADMIN | Agente Administrativo | Documentação, organização administrativa, registos e conformidade | Perfil existente; não realiza pagamentos nem altera permissões sem aprovação |

**Composição sugerida sem criar agentes:** MARKETING assume estratégia e calendário; CREATOR assume copywriting e criação textual; PRODUCER assume narrativa/storyboard e coordenação de produção; ANALYST faz QA/medição independente; SCOUT pesquisa oportunidades; RESEARCH valida evidências; SALES e SUPPORT/COMMUNITY cobrem os vários momentos comerciais; OPERATIONS/ADMIN controlam execução e registo; MOTHER orquestra.

## 6. Nave-Mãe e catálogo de modelos — estado actual do código local

### 6.1 Canais no registry

| Canal | Modelos permitidos | Condições de execução |
|---|---|---|
| Standard | Gemini `gemini-3.5-flash-lite`; Z.AI `glm-4.7-flash`; OpenRouter `z-ai/glm-5.3:free` | Credencial, modelo exacto, quota gratuita, billing/overage e política de dados têm de passar individualmente. |
| Advanced | Gemini `gemini-3.8-flash`; Z.AI `glm-4.5-flash`; OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` | Mesmos gates; OpenRouter Advanced permanece limitado a dados públicos enquanto a política específica não for aceite. |

Groq foi removido do registry, fallback e configuração activa. Os registos históricos D1 que ainda indiquem Groq são preservados para auditoria; a camada de routing não deve voltar a chamá-lo. Workers AI mantém binding/código de diagnóstico, mas não é elegível enquanto plano, quota e ausência de overage não forem confirmados. Gemini 4 Hydrogen não é permitido no router.

### 6.2 Elegibilidade e evidência

A presença de um modelo no registry ou de um Secret no Worker não prova elegibilidade. A elegibilidade exige credencial, identificador permitido, quota específica, billing gratuito, overage desactivado e política de dados aplicável. Como a quota e o billing efectivos não foram revalidados, as flags de execução de Gemini e Z.AI em `[vars]` estão agora em `false/unknown`; Workers AI e OpenRouter também permanecem bloqueados. A Gemini 3.5 Flash-Lite foi reportada anteriormente como testada, mas isso não prova o estado actual do plano nem o overage da conta. Não foi feita chamada real de inferência nesta execução.

O circuito de saúde é persistido por fornecedor/canal e falha fechado quando o armazenamento de estado não está disponível. O verificador independente está desactivado por defeito (`INDEPENDENT_VERIFIER_ENABLED=false`, limite diário zero). Fallback só ocorre entre fornecedores que passam todos os gates; não existe fallback pago.

### 6.3 Pesquisa e multimédia

Tavily Search/Extract usam primeiro o modo keyless documentado, sem API key e dentro de fair-use. A chave de conta só pode ser usada como fallback depois de quota gratuita e bloqueio de overage explicitamente confirmados. O caminho keyless não foi testado contra o serviço externo nesta execução.

Z.AI `glm-4.6v-flash` é um adaptador separado de visão e exige credencial, billing gratuito, overage desactivado e confirmação própria de quota do modelo. Transcrição Gemini e TTS Gemini têm gates adicionais de quota, política de dados e armazenamento privado. Geração de imagem/vídeo não está implementada como capacidade operacional.

## 7. SCOUT, copywriting e produção

- **SCOUT:** pesquisa Search/Extract disponível pelo modo Tavily keyless, sujeito a fair-use e ao sucesso do fornecedor. A ferramenta exige fontes e datas e não pode inventar contactos, dimensão de mercado ou oportunidades. O agendamento diário não equivale a pesquisa contínua; não existe prova de execução autónoma externa bem-sucedida nesta execução.
- **CREATOR:** copywriting, storytelling, funis, objecções, CTAs e adaptação por canal fazem parte do currículo e do contrato normal de execução. A certificação depende de exercício, avaliação independente e aprovação do Fundador.
- **Vídeo:** `media.prepare_video` prepara um pacote de produção e devolve `prepared_not_rendered`; não renderiza vídeo.
- **Visão:** análise de imagem/documentos/vídeo só pode chamar Z.AI GLM-4.6V quando todos os gates de quota/billing e o armazenamento privado passam.
- **Áudio:** transcrição e síntese têm gates Gemini próprios. Com B2 write-lock activo e atestação de uso total pendente, a síntese WAV privada permanece bloqueada.
- **Geração:** `image.generate` permanece explicitamente não implementado; geração de vídeo não tem renderer/API activo comprovado.

## 8. Matriz de integrações e canais externos — estado local, não certificação externa

| Serviço/capacidade | Evidência no código local | Limite/estado |
|---|---|---|
| Gemini | Modelos Standard/Advanced e gates de quota/billing/data policy | Credencial/quota efectiva não revalidada; nenhuma inferência real nesta execução |
| Z.AI | GLM-4.7-Flash/4.5-Flash no router; GLM-4.6V no adaptador de visão | Quota de visão e estado real da chave não certificados nesta execução |
| OpenRouter | Modelos free exactos, limite interno e verificação de quota de conta | Chave/quota actual não revalidadas; Advanced só dados públicos sem política aceite |
| Groq | Removido do runtime e fallback | Apenas histórico de configuração/registos; não elegível |
| Workers AI | Binding e caminho de diagnóstico preservados | Gated off até confirmação do plano Free, quota e overage |
| Tavily | Search/Extract keyless; account-key fallback protegido por flags | Fair-use externo; sem teste real nesta execução |
| WhatsApp Cloud API | Webhook inbound assinado, idempotência e fila de revisão humana | Migration 0044, Secrets Meta e canal não certificados em produção; sem envio automático |
| Notion | Pesquisa e leitura read-only, paginada e limitada; rotas Founder-only | Secret/acesso real não confirmados; teste de ligação valida apenas identidade |
| Backblaze B2 | Adapter S3, inventário versionado e diagnóstico read-only | Migration 0045 e atestação de consumo total pendentes; escritas bloqueadas |
| Cloudinary | Adapter com verificação de uso antes de sincronizar | Conta/quotas e sincronização real não testadas nesta execução |
| Metricool / Meta / TikTok / YouTube | Handoff manual e links externos | Sem publicação automática comprovada |
| Canva / Adobe / HeyGen / Runway / Kling / CapCut | Não há prova de adapter activo no Worker nesta execução | Não classificar como integração operacional |

O Social Hub é outbox/handoff manual. `Autorizar execução manual` não significa publicar. Uma publicação só é confirmada com referência externa do post e URL pública verificável.

## 9. Biblioteca multimédia — critérios de fechamento

Estado actual: **BLOQUEADA PARA ESCRITA**. A biblioteca D1 e o adapter B2 existem; o diagnóstico disponível é read-only. A Fase 45 adiciona inventário de versões/delete markers, reserva de capacidade e lease D1; a limpeza automática de multipart também está desactivada por defeito e exige aprovação/lease. A migration `0045_b2_storage_write_lock` não está confirmada em produção e o consumo total dos outros buckets não está atestado. Não executar uploads, TTS, PutObject, DeleteObject ou multipart até que esses pré-requisitos sejam confirmados. O estado de leitura não deve ser apresentado como teste completo de integração.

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

## 11. Registo de segurança — execução de 21-12-2026

- Foram preservadas todas as alterações locais; não houve reset, clean, rebase ou mudança de branch.
- Não foram aplicadas migrations em D1 de produção, alterados Secrets/billing, efectuadas escritas de produção ou executado deploy.
- Não foram feitas chamadas reais de inferência Gemini, Z.AI, OpenRouter ou Workers AI.
- Não foi feita pesquisa externa Tavily, mensagem WhatsApp/email, contacto de lead, publicação social, pagamento ou compromisso comercial.
- Os testes locais usam mocks e SQLite local; não provam credenciais, quotas, partilhas externas, nem estado de Worker/Pages/D1 em produção.
- A exportação SQL histórica de produção foi gerada mas não restaurada numa D1 isolada; a recuperação continua por certificar.
- As migrations 0044, 0045 e 0046 existem no repositório local; a aplicação em produção não foi confirmada. Não inferir estado de produção a partir dos ficheiros locais.
- A bateria global final permanece pendente.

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


## 13. Adenda de reconciliação — 21 de Dezembro de 2026

Esta adenda complementa o baseline histórico de 16 de Dezembro; não altera retroactivamente as observações daquele dia.

### Backblaze B2 e protecção contra overage

- O armazenamento configurado para o projecto é Backblaze B2, bucket privado pechoty2, região eu-central-003. A presença dos valores de configuração no wrangler.toml não prova que as credenciais actuais funcionem; nenhum secret foi lido.
- A auditoria de integração é read-only: percorre todas as páginas de ListObjectVersions, conta versões retidas e marcadores de eliminação, verifica HeadObject e lê um byte de um activo D1 existente. Não cria, elimina nem altera objectos.
- O estado desta auditoria é read_only e não pode ser apresentado como teste de escrita/remoção. O estado success fica reservado a um teste completo de escrita, leitura e remoção, que não foi executado nesta fase.
- B2_STORAGE_USAGE_VERIFIED permanece false em produção e preview. B2_OTHER_BUCKETS_BYTES=0 é apenas um valor de configuração e não constitui, sem a atestação, prova de que não existem outros buckets.
- A migration 0045_b2_storage_write_lock.sql cria um lease global, único e expirável em D1. A cadeia /health e o Command Center reconhecem a migration e a tabela b2_storage_write_locks.
- A criação de uploads multipart, os activos directos e a síntese de áudio adquirem o lease e verificam a capacidade antes da escrita. Uploads multipart pendentes permanecem reservados em D1 durante a transferência. Se a migration, o lease, a atestação da conta ou o inventário falharem, a escrita é recusada.
- A migration 0045 está apenas no working tree. Não foi aplicada em D1 de produção; os uploads B2 continuam bloqueados até à migração aprovada e à atestação manual do Fundador.
- Os testes locais cobrem paginação do inventário, reconciliação de versões, lock exclusivo, falha fechada, escrita directa, multipart e TTS com mocks. Não provam conectividade real, permissões reais, billing da conta nem deploy.

### Evidência local desta adenda

- Node: 65 testes focados em armazenamento, biblioteca, activos e síntese de áudio aprovados.
- Python: 27 testes focados em segurança multimédia, readiness e Command Center aprovados.
- Sem chamadas reais a Gemini, B2, OpenRouter, Z.AI ou Workers AI; sem escrita D1 de produção, secrets, billing ou deploy.


### Separação do FOUNDER_ADVISOR — 21 de Dezembro

- O contexto do FOUNDER_ADVISOR é limitado a knowledge_items e operational_memory com access_level=restricted e department=Fundador.
- O agente pessoal, as suas tarefas, documentos, eventos, aprovações, métricas, currículos, permissões e schedules não são apresentados a operadores; o Fundador mantém acesso.
- A orquestração empresarial da IA Mãe exclui o agente pessoal. A criação e execução directa de tarefas pessoais é Founder-only.
- O briefing pessoal é manual-only. A tarefa empresarial do CREATOR não depende nem lê o resultado do FOUNDER_ADVISOR.
- A migration 0046_founder_advisor_manual_only.sql desactiva a schedule legada sem apagar dados. Está apenas no working tree e não foi aplicada em produção.


## 15. Reconciliação das fases 44–48 — estado do código local em 21-12-2026

Detalhe da Fase 47: `docs/operating-model/phase-47-notion-readonly.md`.

Detalhe da Fase 48: `docs/operating-model/phase-48-crm-lead-deduplication.md`.

Esta secção prevalece sobre descrições históricas anteriores quando exista conflito. Distingue implementação local de activação em produção: o código presente no repositório não prova que as migrações foram aplicadas, que os Secrets existem ou que os serviços externos foram testados.

| Área | Implementação local verificada | Estado externo/produção | Limite operacional actual |
|---|---|---|---|
| WhatsApp Cloud API (Fase 44) | Webhook de entrada com verificação HMAC-SHA256, limite de corpo, idempotência, consentimento e fila de revisão humana | Migration 0044 e Secrets Meta não confirmados como aplicados/configurados em produção | Apenas recepção quando configurado; sem envio, resposta automática ou publicação |
| Backblaze B2 (Fase 45) | Inventário de versões/delete markers, diagnóstico read-only, bloqueio fail-closed e lease D1 para escritas | Migration 0045 não aplicada; uso total da conta não atestado | Escritas e uploads permanecem bloqueados até confirmação de quota, binding, migração e capacidade |
| FOUNDER_ADVISOR (Fase 46) | Agente pessoal manual-only, segregação de dados, exclusão de cron e controlos Founder-only | Migration 0046 não aplicada em produção | Não participa em scheduler, orquestração empresarial ou vistas de operadores |
| Notion (Fase 47) | Pesquisa e leitura read-only de conteúdo de páginas, com paginação, profundidade, blocos e pedidos limitados | Secret NOTION_API_KEY e acesso real não confirmados; sem teste externo nesta fase | Só GET; sem criação, edição, arquivo ou eliminação de páginas |

O adaptador Notion limita a leitura a 200 blocos, profundidade 2 e 12 pedidos por página, marca respostas truncadas e não segue links externos. A pesquisa apresenta apenas objectos `page`. A UI permite pré-visualizar conteúdo e abrir a página original. Pesquisa, teste de credencial e leitura de páginas são Founder-only até existir uma separação de permissões por workspace e âmbito de dados. A validação local usa respostas simuladas; não prova acesso real ao workspace Notion.

A Fase 48 acrescenta deduplicação por email+serviço durante a retenção activa, preservando consentimento e evitando tarefas SALES duplicadas.

A bateria global final permanece pendente. Não houve nesta etapa aplicação de migrações D1, alteração de Secrets, chamadas reais ao Notion, alterações de billing, deploy ou publicação.


## Transição de fases — 21-12-2026

A Fase 2 foi aprovada pelo Fundador e encerrada nesta data. O roster aprovado mantém 12 agentes empresariais (`MOTHER`, `SCOUT`, `RESEARCH`, `ANALYST`, `MARKETING`, `CREATOR`, `SALES`, `SUPPORT`, `COMMUNITY`, `PRODUCER`, `OPERATIONS`, `ADMIN`) e um `FOUNDER_ADVISOR` pessoal isolado. As competências especializadas não criam novos agentes. A Fase 3 está em execução local; não confundir código/migrations presentes no working tree com estado aplicado em produção. A validação integrada e a reconciliação Worker/Pages/D1 de produção continuam pendentes.


## Snapshot de produção reconciliado — 21-12-2026

Leitura read-only do Cloudflare confirmou: Pages `niculeseu-nicolau-site` com deployment canónico `success` no commit `cb29bad0b6a76cae4f92773402539fffdaec6e30`; Worker `niculeseu-company-api` versão 323 com 100% do tráfego; D1 `niculeseu-company-crm` com 67 tabelas e última migration aplicada `0042_openrouter_free_request_guard`. A D1 tem 12 agentes empresariais e `FOUNDER_ADVISOR`, todos activos, e uma conta Founder activa com MFA habilitado. As migrations 0043–0046 permanecem pendentes.

O snapshot D1 apresenta 29 tarefas pendentes, 28 falhadas e 10 concluídas. Os dois schedules existentes estão desactivados e as três flags de scheduler/auto-recovery no Worker activo estão `false`, apesar do cron `*/5` continuar configurado. As falhas incluem quota/rate limit Gemini, 429 em OpenRouter/Z.AI, falhas de modelo e timeouts. A configuração activa do Worker ainda tem flags de quota/billing gratuitas em `true` e verificador independente ligado com limite 10/dia; são atestações versionadas, não verificação independente das contas. O working tree local já fecha estes gates, mas não foi publicado. Os Secrets de WhatsApp não constam da versão activa; os Secrets Notion estão presentes sem teste real; a atestação de uso total B2 não está presente. O gate local para login Founder por MFA ainda não foi publicado, pelo que o login legado continua disponível na versão activa.

O código local fecha também o login legado do Fundador, obrigando ao fluxo de conta com MFA. A produção continua na versão 323 e não recebeu esta correcção. A política de 2FA da conta Cloudflare continua com `enforce_twofactor=false`, distinta do MFA da aplicação. Nenhum dado de produção, Secret, billing, migration ou deployment foi alterado durante a reconciliação.


Verificações focadas em 21-12-2026: 50 testes Python e 94 testes Node passaram nos módulos de segurança, roster, providers, health, storage, WhatsApp, Notion e CRM. Sintaxe do Worker/app/admin inline JS, TOML e `git diff --check` também passaram. A suite global não foi executada nesta fase.
