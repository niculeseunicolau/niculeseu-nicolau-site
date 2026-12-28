# Pechoty Entertainment — Escritório IA

Plataforma operacional interna da Pechoty Entertainment. A IA Mãe coordena 12 agentes empresariais e um Especialista Pessoal do Fundador, com âmbito separado; o Fundador mantém a autoridade final sobre decisões empresariais e todas as acções externas sensíveis.

**Princípio de produto:** a pessoa começa por um objectivo ou conteúdo; a IA Mãe identifica o trabalho, distribui tarefas, os agentes produzem entregáveis, o sistema verifica e o Fundador valida o que exige decisão humana.

## Arquitectura alvo e último snapshot conhecido (não revalidado nesta execução)

| Camada | Implementação |
|---|---|
| Website público e escritório privado | Cloudflare Pages · projecto `niculeseu-nicolau-site` |
| API e execução | Cloudflare Worker `niculeseu-company-api` |
| Dados operacionais | Cloudflare D1 `niculeseu-company-crm` |
| Orquestração | Uma IA Mãe (MOTHER), um Worker e uma base D1 |
| Canais de execução | STANDARD e ADVANCED; são políticas lógicas, não sistemas separados |
| Armazenamento de ficheiros | Backblaze B2 S3, bucket privado `pechoty2`; diagnóstico actual read-only; migration 0045 e atestação de consumo total pendentes; escritas bloqueadas |
| Fuso de operação | `Africa/Luanda` |

**Estado de publicação verificado em 22-12-2026:** Pages `niculeseu-nicolau-site` tem deployment de produção `a49fa1f8-21b7-406d-968e-c2443cf263e1` em estado `success`, associado ao commit `52c9e5de4f6acba957b67a4cf9895f09d0ab1d8c`. O Worker `niculeseu-company-api` está no deployment `8afe1a52-f9e6-4de7-9356-1627f956c47f`, com 100% do tráfego na versão 325 (`b2ad515b-a785-41fe-a6b6-05cfeb87033a`). O conteúdo activo do Worker foi comparado com o bundle de release e o SHA-256 coincide (`c7330dcfc246772b4cf8acbe2462ffcd62103b8c1dc46baff026075fc0d4741c`). O smoke test HTTP público confirmou `GET /health` com HTTP 200 e corpo exacto `{"status":"ok"}` (15 bytes). O endpoint de sessão, com a origem legítima do Pages e sem credenciais, devolveu HTTP 401 e `{"authenticated":false}`; a origem externa não autorizada recebeu HTTP 403 `Origin not allowed`, e o preflight legítimo recebeu HTTP 204. O corpo público de `/health` não contém campos de diagnóstico interno. A publicação de código não implica que integrações externas bloqueadas estejam activas.

## Experiência administrativa

A navegação foi consolidada em sete espaços, preservando as 16 secções funcionais originais:

| Espaço | Secções |
|---|---|
| **Comando** | Visão geral, Conversa com IA Mãe, Nave-Mãe |
| **Equipa** | 12 agentes empresariais + 1 especialista pessoal, Salas de trabalho, Formação e avaliação |
| **Trabalho** | Fila de trabalho, Entregáveis e documentos |
| **Conhecimento** | Memória empresarial |
| **Comercial** | CRM e oportunidades, Atendimento e marcações |
| **Estúdio de conteúdo** | Biblioteca multimédia, Campanhas editoriais, Publicação social |
| **Sistema** | Integrações, Segurança e acessos |

As secções mantêm os seus IDs, permissões, carregadores e contratos de API; a unificação é de navegação e contexto, não de dados ou endpoints diferentes. O Centro de Comando apresenta indicadores consultados na D1 e na configuração do Worker e encaminha para a próxima acção. O plano da IA Mãe é opcional, gerado apenas a pedido pelo Fundador, com snapshot factual e rota Z.AI explícita sem fallback para fornecedores pagos; não executa as recomendações nem substitui as prioridades determinísticas.

## Equipa — 12 agentes empresariais + 1 especialista pessoal

| Agente | Responsabilidade principal |
|---|---|
| MOTHER — IA Mãe | Direcção operacional, decomposição de objectivos, atribuição e supervisão |
| FOUNDER_ADVISOR | Especialista pessoal do Fundador: oportunidades, rendimento, marca pessoal, metas e desafios; separado da operação empresarial |
| SCOUT | Pesquisa e recolha de informação pública |
| RESEARCH | Método de pesquisa, fontes e verificação |
| ANALYST | Métricas, avaliação, controlo de qualidade e evidência |
| MARKETING | Estratégia de marca, campanhas, calendário e canais |
| CREATOR | Copywriting, storytelling, ganchos, guiões curtos, legendas e CTA |
| PRODUCER | Estrutura audiovisual, guião, storyboard e análise de ficheiros |
| SALES | Qualificação comercial, propostas e seguimento interno |
| SUPPORT | Atendimento, triagem e encaminhamento de pedidos |
| COMMUNITY | Relacionamento, experiência do cliente e pós-venda |
| OPERATIONS | Processos, prioridades, dependências e prazos |
| ADMIN | Registos, documentação, conformidade e controlo operacional |

Existem 12 agentes empresariais e um único Especialista Pessoal do Fundador. O `FOUNDER_ADVISOR` mantém âmbito separado, pesquisa oportunidades verificáveis em Angola, África e mercados lusófonos, valida elegibilidade/custos/pagamentos/risco e define metas e desafios. Quando uma oportunidade pertence à Pechoty, prepara a delegação à IA Mãe; não mistura orçamento, marca, contactos ou activos pessoais e empresariais. O `FOUNDER_ADVISOR` opera apenas por solicitação manual do Fundador; a rotina legada `daily_founder_briefing` foi desactivada e não deve ser apresentada como automação activa. O briefing não é executado pelo scheduler. Métricas sociais só são comunicadas quando existirem dados ligados e verificáveis. A criação genérica de agentes adicionais continua bloqueada.

## Modelos e integrações de IA

### Ordem de fornecedores e canais

A direcção operacional é Gemini como IA Mãe, com Z.AI e OpenRouter como fornecedores alternativos. Groq foi retirado do encaminhamento e da configuração activa; existem testes de regressão que confirmam que não é chamado. Registos históricos que ainda indiquem Groq são preservados para auditoria e normalizados pelo router. Workers AI permanece gated off e não participa no encaminhamento de texto nem na geração multimédia. A ordem de fallback só opera quando credencial, modelo exacto, quota gratuita, billing/overage e política de dados estiverem confirmados. Make AI é uma camada de agentes/orquestração accionada por cenário/webhook, não um endpoint de inferência OpenAI-compatível que possa substituir Groq por simples troca de URL.

O registry define Gemini `gemini-3.5-flash-lite` para `standard` e `gemini-3.8-flash` para `advanced`. Estes nomes de modelo não provam quota gratuita nem ausência de cobrança: cada rota exige credencial, política de billing, overage, quota por modelo e política de dados confirmados. Gemini `gemini-4-hydrogen` permanece inelegível; Z.AI `glm-4.5-flash` só é fallback quando todos os gates correspondentes passam. A transcrição usa Gemini 3.5 Flash-Lite e a síntese de voz usa Gemini 3.8 Flash-Lite TTS, ambas sujeitas a gates independentes de quota, billing e armazenamento. Batch, Flex e Priority permanecem bloqueados. Nenhum modelo pago é usado como fallback.

A integração Z.AI usa a API de Chat Completions:

| Canal / finalidade | Modelo |
|---|---|
| Texto corrente, STANDARD | `glm-4.7-flash` |
| Texto avançado, ADVANCED | `glm-4.5-flash` |
| Visão e ficheiros | `glm-4.6v-flash` |

A documentação pública de preços da Z.AI lista condições gratuitas para modelos específicos, mas isso não comprova o plano, a quota restante ou a ausência de overage da conta Pechoty. A elegibilidade de `glm-4.6v-flash` depende de uma flag de quota própria e da política do canal de visão. Gratuito não significa ilimitado: a conta continua sujeita a quotas, concorrência, limites de ficheiro e políticas de utilização. A documentação de GLM-4.6V anuncia entrada multimodal para imagem, vídeo, texto e ficheiros, com contexto de 128K. Fontes oficiais: [preços Z.AI](https://docs.z.ai/guides/overview/pricing), [Chat Completions](https://docs.z.ai/api-reference/llm/chat-completion) e [GLM-4.6V](https://docs.z.ai/guides/vlm/glm-4.6v).

**Credencial:** o último estado registado indicava binding Secret `ZAI_API_KEY` no Worker; não foi revalidado em 21-12-2026. O valor permanece oculto e nunca deve ser guardado em código, HTML, `wrangler.toml`, GitHub, D1 ou no navegador. A presença do Secret não prova uma chamada bem-sucedida; falta uma execução real registada na telemetria.

### Outros fornecedores

- **Gemini:** o Worker tem configuração para os modelos Standard/Advanced. Não declarar quota, billing ou overage como confirmados sem verificar os valores efectivos e o painel do fornecedor. Gemini 4 Hydrogen continua desactivado.
- **Groq:** removido do encaminhamento e da configuração activa; apenas testes de regressão e histórico de migração o mencionam.
- **Workers AI:** desactivado; não é utilizado como fallback nem para geração multimédia.
- **OpenRouter:** modelos gratuitos exactos e gates de quota/data-policy estão no router; a chave, quota actual e elegibilidade de conta não foram revalidadas nesta execução. Advanced só pode processar dados públicos até existir política específica aceite.
- **Tavily:** Search/Extract usam primeiro o modo keyless sem API key, sujeito ao fair-use do fornecedor. O fallback com `TAVILY_API_KEY` só é permitido quando a quota gratuita e o bloqueio de overage estão explicitamente confirmados; erros comuns keyless nunca activam a chave.
- **Z.AI:** GLM-4.7-Flash e GLM-4.5-Flash constam do router de texto; GLM-4.6V-Flash é um modelo separado de visão, sujeito a flag de quota própria. A presença no registry não comprova teste real nem ausência de custos.
- A telemetria `provider_health` e `provider_usage_daily` já contém registos de utilização e falhas anteriores; esses registos não substituem um teste de ponta a ponta depois deste deploy.
- A geração de imagem, vídeo e voz sintética continua desactivada: os endpoints verificados não têm quota API gratuita confirmada. Canva e Adobe permanecem destinos de produção assistida pelos conectores ligados, sem alegar geração automática no Worker.

## Biblioteca multimédia e produção editorial

O código da Fase 17 prepara ingestão multipart privada, validação do tipo real do ficheiro, propriedade, idempotência, registo de auditoria e tarefas de análise. Os limites definidos são:

| Tipo | Formatos aceites no código | Limite de ingestão |
|---|---|---:|
| Imagem | JPEG, PNG, WebP, GIF, AVIF | 50 MB |
| Áudio | MP3, WAV, M4A/MP4, AAC, OGG, WebM, FLAC | 250 MB |
| Vídeo | MP4, MOV, Matroska/MKV | 200 MB |
| Documento | PDF, DOCX, XLSX, PPTX, JSONL | 100 MB |
| Texto estruturado | TXT, Markdown, CSV | 1 MB |

O fluxo é: upload do Fundador → validação → armazenamento privado → análise por PRODUCER → tarefas dependentes → rascunhos por plataforma → edição e aprovação humana. As saídas editoriais são separadas para TikTok, YouTube, Instagram, Facebook/Meta e WhatsApp, respeitando o formato e objectivo de cada canal. Imagens não compatíveis são preservadas no original e recebem um derivado JPEG para visão; o Worker valida novamente os bytes e dimensões antes de chamar GLM-4.6V-Flash. PDF usa URL de ficheiro, vídeo usa URL assinada e áudio fica armazenado sem transcrição paga.

**Estado de implementação local:** o adaptador Backblaze B2 usa API S3 compatível, Signature V4, HTTPS e uploads multipart, mas a salvaguarda da Fase 45 mantém todas as escritas bloqueadas até existir atestação do consumo total da conta, migration `0045_b2_storage_write_lock`, tabela de leases e binding/credenciais válidos. O diagnóstico actual é estritamente read-only (inventário de versões, HeadObject e leitura parcial); não executa PutObject nem DeleteObject. A margem interna de 8 GiB não garante ausência de custos do fornecedor. A aplicação não assume que o uso dos outros buckets é zero. O estado da produção deve ser revalidado antes de qualquer deploy; esta documentação local não prova que 0045/0046 foram aplicadas. R2 continua desactivado. A migration 0029, anteriormente criada para Tigris, permanece como histórico e não deve ser removida destrutivamente.

Áudio pode ser transcrito com Gemini 3.5 Flash-Lite até 14 MB e convertido em locução WAV privada com Gemini 3.8 Flash-Lite TTS até 4.000 caracteres apenas quando as flags de quota/billing, permissões e armazenamento privado passam. Com a escrita B2 bloqueada, estes fluxos não devem ser apresentados como operacionais; ficheiros maiores não são enviados ao modelo. Geração de imagem e vídeo continua desactivada por falta de quota API gratuita confirmada. HDR é uma característica de vídeo/codec, não uma extensão de ficheiro; a aceitação do content-type não garante descodificação de todos os codecs.

Nenhum rascunho é publicado automaticamente. A aprovação interna, a autorização externa e a prova de publicação são estados distintos. Os adaptadores de publicação directa para TikTok, YouTube, Meta/Instagram e WhatsApp não estão activos no Worker.

## Limpeza de documentos gerados

O Fundador pode apagar um artefacto Markdown individual. A operação é auditada e preserva a tarefa, o task run, as verificações e o histórico do agente. Não existe eliminação em massa nem limpeza automática.

## Operação, segurança e custos

- A IA Mãe pode decompor um objectivo em tarefas e atribuí-las aos agentes existentes.
- Tarefas respeitam dependências, tentativas máximas, leases e verificação independente quando configurada.
- Falhas permanentes não são repetidas automaticamente; o Fundador pode reabrir depois de corrigir a causa, mantendo histórico.
- Os agentes não enviam mensagens externas, não confirmam marcações, não executam pagamentos e não assinam contratos.
- Publicações, mensagens em massa, compromissos comerciais, pagamentos e contratos exigem aprovação do Fundador e integração externa validada.
- A ferramenta de cada agente é limitada por catálogo, allowlist, grants D1 e verificação no servidor; o acesso é negado por omissão.
- Segredos são armazenados apenas como Cloudflare Worker Secrets.
- O objectivo financeiro actual é **0 USD**: não activar overage, serviços pagos, campanhas pagas ou recursos com cobrança não bloqueável.

## Estado da D1 de produção e migrações

A D1 de produção foi actualizada até `0028_openrouter_provider_usage` em 17-12-2026. A cópia isolada `niculeseu-company-crm-restore-20261216` permanece preservada; a cópia `niculeseu-company-crm-restore-20261217` foi usada para testar a migration 0028 e está destinada a previews. Foram comparadas as contagens das 59 tabelas operacionais entre produção e a cópia preservada, sem diferenças. Produção mantém 12 agentes, 15 tarefas, 59 eventos operacionais e 5 pipelines.

| Migração | Objectivo | Estado em produção |
|---|---|---|
| `0004_safe_baseline_agent_reconciliation` | Baseline e reconciliação dos 12 agentes existentes | Aplicada |
| `0005`–`0010` | Segurança, acessos, formação, operações de clientes e protecção do webchat | Aplicadas |
| `0011_central_knowledge_operational_memory.sql` | Governed knowledge, immutable versions and approved operational memory | Applied and verified |
| `0012_agent_execution_tools` | Ferramentas de execução e registo auditável | Aplicada |
| `0013_founder_reviewable_company_knowledge` | Pechoty company profile seeded as a draft for Founder review; aprovação e versionamento | Aplicada |
| `0014_durable_task_dispatch` | Dependências, leases, critérios de aceitação e despacho | Aplicada |
| `0015_independent_task_verification`–`0016_human_verification_idempotency` | Verificação independente, idempotência e certificação humana | Aplicadas |
| `0017_mothership_dual_channels.sql` | Política de execução STANDARD/ADVANCED | Applied and verified |
| `0018_document_artifact_store.sql` | Armazenamento de documentos e entregáveis | Applied and verified |
| `0019_operational_archive_editorial_and_retry_recovery.sql` | Arquivo operacional, pacotes editoriais, recuperação de tentativas | Applied and verified |
| `0020_social_hub_dispatch.sql` | Outbox e ledger de entrega do Social Hub | Applied and verified |
| `0021_event_driven_read_tools.sql` | Ferramentas de leitura de eventos e dados autorizados | Aplicada |
| `0022_public_repository_read_tool` | Ferramenta segura de leitura de repositório | Aplicada e verificada |
| `0023_provider_usage_daily_telemetry` | Telemetria diária de utilização dos fornecedores | Aplicada e verificada |
| `0024_reusable_production_pipelines` | Modelos e execuções de pipelines | Aplicada e verificada |
| `0025_owned_media_assets` | Propriedade e gestão dos assets multimédia | Aplicada e verificada |
| `0026_unified_media_library` | Biblioteca multimédia, análises e rascunhos por canal | Aplicada e verificada |
| `0027_provider_resilience` | Estado persistente de saúde e circuit breaker | Aplicada e verificada |
| `0028_openrouter_provider_usage` | Permite telemetria diária do OpenRouter sem perder agregados anteriores | Aplicada e verificada em 17-12-2026 |
| `0029_tigris_storage_usage` | Tabela histórica criada durante avaliação Tigris; sem utilização pelo adaptador Backblaze | Aplicada e preservada; não utilizada |

A D1 antiga de teste criada em 12-12 continua desactualizada e não deve ser usada como backup. A cópia isolada de 16-12 permanece preservada sem alterações; a cópia de 17-12 é ambiente de teste/preview e pode receber migrations de validação. Ambas permanecem separadas da base operacional.

**Regra de recuperação:** a cópia isolada de 16-12 é a referência de restauro actual e foi validada por comparação das 48 tabelas e 355 registos. Está no mesmo fornecedor Cloudflare, não é uma cópia off-site. Antes de alterações destrutivas futuras, manter uma exportação SQL descarregada e preservada fora do serviço de origem, além da cópia D1 isolada; não confundir bookmark ou URL temporário com ficheiro de backup.


O dispatcher usa um **five-minute Cron Trigger** (`*/5 * * * *`); o Worker restringe a execução dos agentes à janela operacional e valida as dependências de cada tarefa.

## Resiliência das APIs

A Fase 18 adiciona um cliente HTTP partilhado com timeout, retry limitado, backoff exponencial, jitter e respeito por `Retry-After`. Erros de autenticação, autorização, modelo inexistente e payload inválido não são repetidos. Pedidos POST ambíguos não são repetidos automaticamente para evitar duplicação de execução ou consumo; o comportamento é conservador para não produzir custos inesperados.

O circuit breaker persistente usa a tabela `provider_health` da migration `0027_provider_resilience`, agora aplicada. A tabela está criada; os contadores serão preenchidos quando houver chamadas elegíveis aos fornecedores. Z.AI tem Secret configurado; a operacionalidade da chamada real deve ser confirmada pelo teste autenticado do Worker e pela telemetria, não apenas pela presença do Secret.

## Validação e desenvolvimento

O workflow GitHub Actions executa:

```bash
node --test tests/*.test.mjs
python -m unittest discover -s tests -v
```

As verificações cobrem contratos de API, segurança, migrations, dispatch, edição editorial, navegação e handlers de runtime. CI verde prova os testes automatizados executados; não substitui a validação de upload real, chamada externa, interface autenticada ou publicação.

Para alterações:
1. Criar uma branch baseada no `main` actual.
2. Alterar UI, API, validação, permissões, auditoria, recuperação e testes como um fluxo coerente.
3. Passar CI e rever o diff.
4. Integrar em `main` depois das verificações.
5. Validar os deployments do Worker e Pages e só declarar funcionalidade de produção quando as dependências reais também estiverem operacionais.


The Pechoty company profile seeded as a draft for Founder review remains governed company knowledge; the approved content is retained with version history. The five-minute Cron Trigger invokes the dispatcher, while the Worker enforces the configured operating window and task eligibility.

## Fases recentes

- **17 — Biblioteca multimédia:** estrutura D1 e rascunhos por canal implementados; upload e pré-visualização aguardam R2.
- **18 — Resiliência de fornecedores:** retry seguro, timeout e circuit breaker persistente implementados; migration 0027 aplicada.
- **19 — Navegação por áreas:** navegação agrupada em espaços de trabalho.
- **20 — Espaços unificados:** sete áreas principais e separadores contextuais, mantendo as 16 secções.
- **21 — Centro de Comando:** prioridades operacionais e plano opcional da IA Mãe, com rota Z.AI exclusiva e sem fallback pago.
- **22 — Normalização multimédia:** validação real dos bytes, dimensões e formatos antes da análise.
- **23 — Consolidação:** navegação, limpeza de documentos auditada e preparação multimédia por canal.
- **24 — Esquema operacional:** migrações `0022`–`0027` aplicadas após restauro isolado.

A plataforma é liderada pelo Fundador. Uma funcionalidade só é considerada operacional quando o seu caminho completo — interface, API, permissões, persistência, auditoria, recuperação e validação — estiver comprovado.


## Multimédia — capacidades gratuitas activas

| Capacidade | Fornecedor/modelo | Estado e limite |
|---|---|---|
| Análise de imagem e ficheiros ligados a tarefas | Z.AI `glm-4.6v-flash` | Modelo de visão configurado; depende de `ZAI_MODEL_GLM_46V_FLASH_FREE_CONFIRMED=true`, credencial elegível e B2 activo. Não gera imagens ou vídeos. |
| Transcrição de áudio para texto | Gemini `gemini-3.5-flash-lite` | Capacidade condicionada à quota/modelo Free Tier, política de dados, overage bloqueado, grant e armazenamento privado; até 14 MB por pedido inline. |
| Geração de imagem | Nano Banana / GLM-Image | Desactivada: sem quota gratuita API confirmada. |
| Geração de vídeo | CogVideoX / Veo | Desactivada: endpoints verificados são pagos ou não estão disponíveis na API gratuita. |
| Geração de voz/áudio | Gemini `gemini-3.8-flash-lite-tts` | Capacidade condicionada à quota TTS, billing/overage, grant PRODUCER e B2 privado; WAV até 4.000 caracteres. Batch/Flex/Priority bloqueados. |

A transcrição só é exposta a SCOUT, RESEARCH, ANALYST e PRODUCER quando todos os gates de fornecedor, quota, política e armazenamento passam, e apenas para activos privados ligados à tarefa corrente. O ficheiro original não recebe URL público permanente. Ficheiros acima de 14 MB ficam guardados sem chamada ao fornecedor e devem ser divididos. A transcrição não publica conteúdo. A síntese de voz gera um WAV privado, ligado ao activo da tarefa e visível na biblioteca; não publica nem envia conteúdo.

Os nomes das flags (`GEMINI_BILLING_MODE`, `GEMINI_PAID_OVERAGE_DISABLED`, `GEMINI_TRANSCRIPTION_FREE_QUOTA_CONFIRMED`, `GEMINI_TTS_*` e `ZAI_MODEL_GLM_46V_FLASH_FREE_CONFIRMED`) representam gates de configuração, não comprovativos do painel do fornecedor. A rota permanece bloqueada quando qualquer confirmação falta. OpenRouter Advanced permanece limitado a dados públicos enquanto a política específica de dados não for aceite; Nano Banana externo e endpoints de geração continuam desactivados.

Documentação oficial: [Gemini 3.5 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite), [Gemini audio understanding](https://ai.google.dev/gemini-api/docs/audio), [Gemini speech generation](https://ai.google.dev/gemini-api/docs/speech-generation), [preços Gemini](https://ai.google.dev/gemini-api/docs/pricing), [Z.AI GLM-4.6V](https://docs.z.ai/guides/vlm/glm-4.6v), [preços Z.AI](https://docs.z.ai/guides/overview/pricing).


## Estado de segurança e integrações — 21-12-2026

- `FOUNDER_ADVISOR` é manual-only e segregado; a rotina diária legada está desactivada.
- WhatsApp tem código local de webhook inbound com assinatura, idempotência e revisão humana; produção depende de migration 0044, Secrets e canal Meta verificado. Não existe envio automático.
- Notion tem pesquisa e pré-visualização read-only de conteúdo, limitada a 200 blocos, profundidade 2, 12 pedidos e 100.000 caracteres por página. Teste de credencial, pesquisa e leitura são Founder-only; o teste actual valida apenas identidade. O Secret e o acesso real a páginas partilhadas ainda exigem teste autenticado. Não existem operações de escrita.
- B2 usa diagnóstico read-only e bloqueio fail-closed de escrita; migration 0045 e atestação de uso total ainda são pré-requisitos. A limpeza multipart automática está desactivada por defeito para B2 e R2 e exige flags explícitas e lease D1.
- A bateria global de testes e a verificação da produção são etapas finais separadas; este repositório local não certifica deployment nem estado actual de Worker, Pages ou D1.


## CRM e retenção de leads

O formulário público e a ferramenta interna de criação de leads partilham uma inserção condicional que evita duplicar o mesmo email+serviço enquanto a retenção de 30 dias estiver activa. Pedidos repetidos não actualizam silenciosamente o registo nem criam novas tarefas SALES. O formulário só grava consentimento como concedido depois da aceitação explícita do aviso; leads criados por agentes permanecem com consentimento `unknown`. A deduplicação local não substitui validação autenticada de todo o ciclo CRM.


## Bloqueio de custos e elegibilidade de fornecedores

Os modelos Gemini e Z.AI permanecem no catálogo, mas as flags de quota gratuita, billing e overage na configuração versionada estão em `false/unknown` enquanto a conta e os limites efectivos não forem verificados pelo Fundador. A Gemini 3.5 Flash-Lite foi anteriormente reportada como testada, mas um teste de modelo não prova a elegibilidade de billing actual. OpenRouter e Workers AI também permanecem bloqueados; Tavily usa apenas o caminho keyless enquanto a chave de conta não tiver quota gratuita e overage confirmados. O verificador independente está desactivado e com limite diário zero.


## Segurança de autenticação

A configuração local fecha também o login legado do Fundador: a autenticação exige email, palavra-passe e MFA; `ADMIN_TOKEN` permanece no Worker Secret como chave-mestra de cifragem MFA. O endpoint público `/health` devolve apenas o estado (`ok`, `degraded` ou `unavailable`); os detalhes de readiness são reservados ao Command Center autenticado.

## CRM Empresarial, Motor de Execução e Preparação Comercial (PR #159 integrado em main; produção Cloudflare ainda não actualizada)

- **Migrations aditivas com rollback:** `migrations/0047_reconcile_disabled_tool_grants.sql` (reconcilia `image.generate` e ferramentas bloqueadas em `agent_tool_permissions`/`agent_tool_catalog` sem apagar histórico) e `migrations/0048_enterprise_crm.sql` (adiciona `crm_accounts`, `crm_contacts`, `crm_consent_events`, `crm_services`, `crm_opportunities`, `crm_activities`, `crm_proposals`, `crm_post_sale_records` e 3 ofertas iniciais sem preços inventados). Scripts de rollback em `migrations/rollbacks/`.
- **Módulo backend:** `worker/crm-enterprise.js` (ciclo comercial completo, pesquisa global, deduplicação sem fusão automática, scoring determinístico com evidências, atribuição inteligente excluindo `FOUNDER_ADVISOR`, conversão explícita/idempotente de lead, propostas versionadas com portão do Fundador, isolamento por workspace, receita realizada vs pipeline estimado separados por moeda, exportação CSV/JSON segura e auditada apenas para Fundador).
- **Motor de execução e diagnóstico:** `worker/execution-guard.js` e `GET /api/admin/tasks/diagnostics` (orçamentos diários/mensais com telemetria fail-closed, selecção de fornecedor elegível, reserva atómica de execução/concorrência, validação do resultado HTTP e verificação explícita, prevenção de ciclos de dependência, classificação não destrutiva de falhas e alerta de zero `task_tool_executions`). Corrigidos: quebras de linha literais `\\n\\n` em `worker/agent-output.js`, regex de markup activo em `document.create`, split de `error_code` no log de falhas, exclusão explícita de `FOUNDER_ADVISOR` no scheduler e uso consistente de `dependencyBlockedSql`.
- **Interface:** separadores acessíveis do CRM empresarial em `#page-leads`, com CRUD guiado de empresas/contactos, evidências append-only de consentimento, oportunidades, serviços, versões de propostas, actividades internas, pós-venda, pesquisa clicável e exportação e painel de diagnóstico somente leitura no Centro de Comando (`#page-command`).
- **Pacote comercial e runbooks:** `docs/commercial/` (3 ofertas iniciais sem preços inventados, apresentação institucional, modelos e piloto sintético) e `docs/operations/reconciliacao-producao-e-proteccao-main.md` (recuperação 71/96/0, reconciliação Workers e protecção da branch `main` com o check `platform-validation`).
- **Estado Git:** PR #159 integrado em `main` pelo commit `efc5b128041feb32865e1cba5bef4e939cddef85` em 2026-12-28. A integração de código não representa publicação em produção.
- **Estado D1 observado em 2026-12-28:** `0043`–`0046` aplicadas; `0047` e `0048` pendentes; as 8 tabelas CRM novas ainda ausentes. Não executar novamente `0043`–`0046`. A migration histórica `0038` está registada na produção apesar de o ficheiro-fonte histórico não estar presente no repositório; não a recriar sem prova.
- **Estado de produção:** inalterado por esta execução. Nenhuma migration D1, deploy Worker/Pages, alteração de segredo ou chamada paga foi executada.
