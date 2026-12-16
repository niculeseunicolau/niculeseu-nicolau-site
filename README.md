# Pechoty Entertainment — Escritório IA

Plataforma operacional interna da Pechoty Entertainment. A IA Mãe coordena a equipa de 12 agentes; o Fundador mantém a autoridade final sobre decisões empresariais e todas as acções externas sensíveis.

**Princípio de produto:** a pessoa começa por um objectivo ou conteúdo; a IA Mãe identifica o trabalho, distribui tarefas, os agentes produzem entregáveis, o sistema verifica e o Fundador valida o que exige decisão humana.

## Arquitectura em produção

| Camada | Implementação |
|---|---|
| Website público e escritório privado | Cloudflare Pages · projecto `niculeseu-nicolau-site` |
| API e execução | Cloudflare Worker `niculeseu-company-api` |
| Dados operacionais | Cloudflare D1 `niculeseu-company-crm` |
| Orquestração | Uma IA Mãe (MOTHER), um Worker e uma base D1 |
| Canais de execução | STANDARD e ADVANCED; são políticas lógicas, não sistemas separados |
| Armazenamento de ficheiros | R2 previsto, ainda não activado |
| Fuso de operação | `Africa/Luanda` |

O deploy de produção de Pages correspondente ao commit `f25fa7271ff4450e91ac970f91697f3afb123276` foi verificado em 16-12-2026 com estado `success`. O identificador do deployment mais recente deve ser consultado no histórico do projecto Cloudflare Pages, para evitar manter um ID obsoleto neste documento. O Worker `niculeseu-company-api` está na versão `16b08759-7197-4126-bfa2-cd80839c6f21`, com 100% do tráfego no deployment `18a065f0-46e6-4c1a-81f1-a4cc3be37418`. Um deploy automático não significa que todas as integrações externas estejam activas.

## Experiência administrativa

A navegação foi consolidada em sete espaços, preservando as 16 secções funcionais originais:

| Espaço | Secções |
|---|---|
| **Comando** | Visão geral, Conversa com IA Mãe, Nave-Mãe |
| **Equipa** | 12 agentes, Salas de trabalho, Formação e avaliação |
| **Trabalho** | Fila de trabalho, Entregáveis e documentos |
| **Conhecimento** | Memória empresarial |
| **Comercial** | CRM e oportunidades, Atendimento e marcações |
| **Estúdio de conteúdo** | Biblioteca multimédia, Campanhas editoriais, Publicação social |
| **Sistema** | Integrações, Segurança e acessos |

As secções mantêm os seus IDs, permissões, carregadores e contratos de API; a unificação é de navegação e contexto, não de dados ou endpoints diferentes. O Centro de Comando apresenta indicadores consultados na D1 e na configuração do Worker e encaminha para a próxima acção. O plano da IA Mãe é opcional, gerado apenas a pedido pelo Fundador, com snapshot factual e rota Z.AI explícita sem fallback para fornecedores pagos; não executa as recomendações nem substitui as prioridades determinísticas.

## Equipa oficial — 12 agentes

| Agente | Responsabilidade principal |
|---|---|
| MOTHER — IA Mãe | Direcção operacional, decomposição de objectivos, atribuição e supervisão |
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

A criação de agentes adicionais está bloqueada. Perfis de trabalho presentes em `.agents/` são instruções de workspace e não aumentam o roster da aplicação.

## Modelos e integrações de IA

### Z.AI — fornecedor principal previsto

A integração de código usa a API de Chat Completions da Z.AI:

| Canal / finalidade | Modelo |
|---|---|
| Texto corrente, STANDARD | `glm-4.7-flash` |
| Texto avançado, ADVANCED | `glm-4.5-flash` |
| Visão e ficheiros | `glm-4.6v-flash` |

A tabela oficial da Z.AI apresenta estes três modelos como gratuitos nas colunas de entrada, entrada em cache, armazenamento em cache e saída. Gratuito não significa ilimitado: a conta continua sujeita a quotas, concorrência, limites de ficheiro e políticas de utilização. A documentação de GLM-4.6V anuncia entrada multimodal para imagem, vídeo, texto e ficheiros, com contexto de 128K. Fontes oficiais: [preços Z.AI](https://docs.z.ai/guides/overview/pricing), [Chat Completions](https://docs.z.ai/api-reference/llm/chat-completion) e [GLM-4.6V](https://docs.z.ai/guides/vlm/glm-4.6v).

**Credencial:** guardar `ZAI_API_KEY` como Secret no Worker `niculeseu-company-api`. Nunca guardar o valor em código, HTML, `wrangler.toml`, GitHub, D1 ou no navegador. A presença da chave, por si só, não prova uma chamada bem-sucedida nem a quota disponível.

### Outros fornecedores

- Gemini, Groq e Cloudflare Workers AI permanecem sujeitos a flags próprias de elegibilidade e política de custo. Não são fallback automático enquanto a gratuitidade aplicável à conta e ao modelo exacto não estiver confirmada.
- Não existe fallback pago.
- Tavily fica bloqueado enquanto a quota gratuita e a ausência de overage não estiverem confirmadas.
- O serviço Z.AI GLM-ASR é distinto dos modelos GLM Flash e tem tarifário próprio. A transcrição automática de áudio não está activada sob a regra de custo zero.
- A pesquisa web integrada da Z.AI, geração de imagem e geração de vídeo também têm preços próprios; não são invocadas pelo fluxo editorial nem pelo plano de comando.

## Biblioteca multimédia e produção editorial

O código da Fase 17 prepara ingestão multipart privada, validação do tipo real do ficheiro, propriedade, idempotência, registo de auditoria e tarefas de análise. Os limites definidos são:

| Tipo | Formatos aceites no código | Limite de ingestão |
|---|---|---:|
| Imagem | JPEG, PNG, WebP, GIF, AVIF | 50 MB |
| Áudio | MP3, WAV, M4A/MP4, AAC, OGG, WebM, FLAC | 250 MB |
| Vídeo | MP4, MOV, Matroska/MKV | 200 MB |
| Documento | PDF, DOCX, XLSX, PPTX, JSONL | 100 MB |
| Texto estruturado | TXT, Markdown, CSV | 1 MB |

O fluxo previsto é: upload do Fundador → validação → armazenamento privado → análise por PRODUCER → tarefas dependentes → rascunhos por plataforma → edição e aprovação humana. As saídas editoriais são separadas para TikTok, YouTube, Instagram, Facebook/Meta e WhatsApp, respeitando o formato e objectivo de cada canal. Imagens não compatíveis são preservadas no original e recebem um derivado JPEG para visão; o Worker valida novamente os bytes e dimensões antes de chamar GLM-4.6V-Flash. PDF usa URL de ficheiro, vídeo usa URL assinada e áudio fica armazenado sem transcrição paga.

**Estado de produção:** uploads novos, pré-visualização e remoção da nova biblioteca permanecem bloqueados porque a migration `0026_unified_media_library` ainda não está aplicada e não existe binding `MEDIA_BUCKET`. R2 está desactivado na conta. Não se deve activar R2 enquanto não existir um caminho verificável de custo zero, pois os limites incluídos não garantem ausência de cobranças por overage. Os registos antigos não são apagados pela nova migration.

Áudio pode ser recebido e guardado quando o armazenamento estiver disponível, mas não é apresentado como transcrito/analisado sem um fornecedor ASR efectivamente gratuito. HDR é uma característica de vídeo/codec, não uma extensão de ficheiro; a aceitação do content-type não garante descodificação de todos os codecs.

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

A última leitura directa da D1 de produção em 16-12-2026 confirmou o ledger até `0021_event_driven_read_tools`. Também confirmou 12 agentes activos. As consultas foram exclusivamente de leitura.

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
| `0022_public_repository_read_tool` | Ferramenta segura de leitura de repositório | Pendente |
| `0023_provider_usage_daily_telemetry` | Telemetria diária de utilização dos fornecedores | Pendente |
| `0024_reusable_production_pipelines` | Modelos e execuções de pipelines | Pendente |
| `0025_owned_media_assets` | Propriedade e gestão dos assets multimédia | Pendente |
| `0026_unified_media_library` | Biblioteca multimédia, análises e rascunhos por canal | Pendente |
| `0027_provider_resilience` | Estado persistente de saúde e circuit breaker | Pendente |

Existem ficheiros de migração no repositório que ainda não correspondem ao esquema de produção. A D1 de teste configurada em `wrangler.toml` não é uma cópia limpa: contém dados e não deve ser tratada como destino vazio nem como prova de restauro.

**Regra de recuperação:** não aplicar migrações pendentes nem substituir dados até o export SQL ser efectivamente descarregado, preservado fora do serviço de origem e restaurado numa D1 isolada com comparação de tabelas e contagens. Um bookmark de Time Travel ou um URL temporário de exportação não substitui um ficheiro de backup recuperável.


O dispatcher usa um **five-minute Cron Trigger** (`*/5 * * * *`); o Worker restringe a execução dos agentes à janela operacional e valida as dependências de cada tarefa.

## Resiliência das APIs

A Fase 18 adiciona um cliente HTTP partilhado com timeout, retry limitado, backoff exponencial, jitter e respeito por `Retry-After`. Erros de autenticação, autorização, modelo inexistente e payload inválido não são repetidos. Pedidos POST ambíguos não são repetidos automaticamente para evitar duplicação de execução ou consumo; o comportamento é conservador para não produzir custos inesperados.

O circuit breaker persistente usa a tabela `provider_health` da migration `0027_provider_resilience`. Até a migration ser aplicada, a interface deve indicar que a persistência de saúde está pendente; não declarar circuit breaker persistente activo em produção.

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

- **17 — Biblioteca multimédia:** fluxo privado e rascunhos por canal implementados no código; D1/R2 ainda bloqueiam a utilização em produção.
- **18 — Resiliência de fornecedores:** retry seguro, timeout e circuit breaker implementados; a persistência D1 depende da migration 0027.
- **19 — Navegação por áreas:** navegação agrupada em espaços de trabalho.
- **20 — Espaços unificados:** sete áreas principais e separadores contextuais, mantendo as 16 secções.
- **21 — Centro de Comando:** prioridades operacionais derivadas de indicadores reais da D1 e configuração do Worker, encaminhando o Fundador para a acção correcta.

A plataforma é liderada pelo Fundador. Uma funcionalidade só é considerada operacional quando o seu caminho completo — interface, API, permissões, persistência, auditoria, recuperação e validação — estiver comprovado.
