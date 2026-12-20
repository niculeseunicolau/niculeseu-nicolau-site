# Pechoty Entertainment — Escritório IA

Plataforma operacional interna da Pechoty Entertainment. A IA Mãe coordena 12 agentes empresariais e um Especialista Pessoal do Fundador, com âmbito separado; o Fundador mantém a autoridade final sobre decisões empresariais e todas as acções externas sensíveis.

**Princípio de produto:** a pessoa começa por um objectivo ou conteúdo; a IA Mãe identifica o trabalho, distribui tarefas, os agentes produzem entregáveis, o sistema verifica e o Fundador valida o que exige decisão humana.

## Arquitectura em produção

| Camada | Implementação |
|---|---|
| Website público e escritório privado | Cloudflare Pages · projecto `niculeseu-nicolau-site` |
| API e execução | Cloudflare Worker `niculeseu-company-api` |
| Dados operacionais | Cloudflare D1 `niculeseu-company-crm` |
| Orquestração | Uma IA Mãe (MOTHER), um Worker e uma base D1 |
| Canais de execução | STANDARD e ADVANCED; são políticas lógicas, não sistemas separados |
| Armazenamento de ficheiros | Backblaze B2 S3, bucket privado `pechoty2`; produção fixada em `MEDIA_STORAGE_PROVIDER=backblaze_b2`; diagnóstico completo de escrita/leitura/remoção ainda pendente |
| Fuso de operação | `Africa/Luanda` |

O deployment de produção do Pages `c404cfb2-dfd8-41bf-b8b6-4394a0a67cf3` foi concluído com estado `success`, associado ao commit `0810e90d763efdc1b1924394f971a193fa11fefd`. O Worker `niculeseu-company-api` está na versão `0c2de81a-2bde-4da2-aed2-4813ef443104`, com 100% do tráfego no deployment `752775f8-e563-49f1-afc9-0dbdd89ca0d9`. Um deploy automático não significa que todas as integrações externas estejam activas.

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

Existem 12 agentes empresariais e um único Especialista Pessoal do Fundador. O `FOUNDER_ADVISOR` mantém âmbito separado, pesquisa oportunidades verificáveis em Angola, África e mercados lusófonos, valida elegibilidade/custos/pagamentos/risco e define metas e desafios. Quando uma oportunidade pertence à Pechoty, prepara a delegação à IA Mãe; não mistura orçamento, marca, contactos ou activos pessoais e empresariais. A rotina `daily_founder_briefing` está agendada para 07:00 (`Africa/Luanda`) e resume tarefas, eventos, agentes e utilização dos modelos. Métricas sociais só são comunicadas quando existirem dados ligados e verificáveis. A criação genérica de agentes adicionais continua bloqueada.

## Modelos e integrações de IA

### Ordem de fornecedores e canais

A direcção operacional é Gemini como IA Mãe, com Z.AI e OpenRouter como fornecedores alternativos. Groq foi retirado do encaminhamento, dos testes e da configuração versionada; registos antigos de agentes que ainda indiquem Groq passam a usar Gemini. Workers AI está desactivado e não participa no encaminhamento de texto nem na geração multimédia. Groq foi removido da configuração activa. A ordem de fallback só opera quando credencial, modelo exacto, quota gratuita e política de custo estiverem confirmados. Make AI é uma camada de agentes/orquestração accionada por cenário/webhook, não um endpoint de inferência OpenAI-compatível que possa substituir Groq por simples troca de URL.

O canal `standard` usa Gemini `gemini-3.5-flash-lite`; o canal `advanced` usa Gemini `gemini-3.8-flash`, ambos no Free Tier e com overage pago bloqueado. Gemini `gemini-4-hydrogen` continua bloqueado por não ter quota gratuita confirmada. Z.AI mantém o fallback gratuito e OpenRouter usa `openrouter/free` em ambos os canais: o router selecciona apenas modelos gratuitos e filtra por suporte a tool calling e structured outputs; o plano Free tem limite publicado de 50 pedidos/dia e 20/minuto. A transcrição usa Gemini 3.5 Flash-Lite e a síntese privada usa Gemini 3.8 Flash-Lite TTS. Nenhum modelo pago é usado como fallback.

OpenRouter usa a rota oficial `openrouter/free`, que só selecciona modelos gratuitos e filtra suporte a ferramentas/saídas estruturadas. O plano gratuito publicado limita o uso a 50 pedidos por dia e 20 por minuto; ao atingir o limite, a chamada pode falhar por rate limit, sem fallback pago. Documentação: [Free Models Router](https://openrouter.ai/openrouter/free/) e [preços/limites](https://openrouter.ai/pricing).

A integração Z.AI usa a API de Chat Completions:

| Canal / finalidade | Modelo |
|---|---|
| Texto corrente, STANDARD | `glm-4.7-flash` |
| Texto avançado, ADVANCED | `glm-4.5-flash` |
| Visão e ficheiros | `glm-4.6v-flash` |

A tabela oficial da Z.AI apresenta estes três modelos como gratuitos nas colunas de entrada, entrada em cache, armazenamento em cache e saída. Gratuito não significa ilimitado: a conta continua sujeita a quotas, concorrência, limites de ficheiro e políticas de utilização. A documentação de GLM-4.6V anuncia entrada multimodal para imagem, vídeo, texto e ficheiros, com contexto de 128K. Fontes oficiais: [preços Z.AI](https://docs.z.ai/guides/overview/pricing), [Chat Completions](https://docs.z.ai/api-reference/llm/chat-completion) e [GLM-4.6V](https://docs.z.ai/guides/vlm/glm-4.6v).

**Credencial:** o binding Secret `ZAI_API_KEY` existe no Worker de produção. O valor permanece oculto e nunca deve ser guardado em código, HTML, `wrangler.toml`, GitHub, D1 ou no navegador. A presença do Secret não prova uma chamada bem-sucedida; ainda falta uma execução real registada na telemetria.

### Outros fornecedores

- **Gemini:** Secret presente; Gemini 3.8 Flash e 3.5 Flash-Lite estão configurados com Free Tier, política de dados aceite e overage pago bloqueado. Gemini 4 Hydrogen continua desactivado.
- **Groq:** removido do encaminhamento e da configuração versionada.
- **Workers AI:** desactivado; não é utilizado como fallback nem para geração multimédia.
- **OpenRouter:** permanece bloqueado até o modelo e a rota gratuita voltarem a passar testes de estabilidade.
- **Tavily:** a rota com chave permanece bloqueada enquanto a quota gratuita e o bloqueio de overage não forem confirmados.
- **Z.AI:** GLM-4.7-Flash e GLM-4.5-Flash para texto; GLM-4.6V-Flash para análise de imagem, vídeo e ficheiros. Os modelos exactos estão configurados em modo gratuito e com overage pago bloqueado.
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

**Estado de produção:** a migration `0026_unified_media_library` está aplicada e a estrutura da biblioteca existe. O adaptador Backblaze B2 usa a API S3 compatível, Signature V4, HTTPS, uploads multipart e o bucket privado `pechoty2` na região `eu-central-003`. As credenciais B2 estão presentes no Worker. O diagnóstico de integração foi ampliado para executar PutObject, HeadObject e DeleteObject num objecto temporário, no mesmo prefixo de um ficheiro existente, e remover o canário no fim. O teste ainda precisa de ser executado na interface após este deploy; um HTTP 403 identifica permissões ausentes de escrita, leitura ou remoção e não deve ser tratado como falha transitória. A guarda da aplicação limita o armazenamento acompanhado a 8 GiB, abaixo da franquia de armazenamento de 10 GB anunciada para contas elegíveis; operações e transferência também devem respeitar as quotas/condições da conta. R2 continua desactivado. A migration 0029, anteriormente criada para Tigris, permanece apenas como estrutura histórica sem utilização; não será removida para evitar alteração destrutiva do histórico D1.

Áudio pode ser transcrito com Gemini 3.5 Flash-Lite até 14 MB e convertido em locução WAV privada com Gemini 3.8 Flash-Lite TTS até 4.000 caracteres. Ambos usam Free Tier Standard e B2 privado; ficheiros de áudio maiores ficam guardados sem chamada ao modelo. Geração de imagem e vídeo continua desactivada por falta de quota API gratuita confirmada. HDR é uma característica de vídeo/codec, não uma extensão de ficheiro; a aceitação do content-type não garante descodificação de todos os codecs.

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
| Análise de imagem, vídeo e documentos | Z.AI `glm-4.6v-flash` | Free Tier; entrada multimodal e saída de texto. Não gera imagens ou vídeos. |
| Transcrição de áudio para texto | Gemini `gemini-3.5-flash-lite` | Free Tier; entrada de áudio e saída de texto; até 14 MB por pedido inline. |
| Geração de imagem | Nano Banana / GLM-Image | Desactivada: sem quota gratuita API confirmada. |
| Geração de vídeo | CogVideoX / Veo | Desactivada: endpoints verificados são pagos ou não estão disponíveis na API gratuita. |
| Geração de voz/áudio | Gemini `gemini-3.8-flash-lite-tts` | Free Tier Standard; WAV privado, texto até 4.000 caracteres, disponível ao PRODUCER. Batch/Flex/Priority continuam bloqueados. |

A transcrição só é exposta a SCOUT, RESEARCH, ANALYST e PRODUCER, e apenas para activos privados ligados à tarefa corrente. O ficheiro original não recebe URL público permanente. Ficheiros acima de 14 MB ficam guardados sem chamada ao fornecedor e devem ser divididos. A transcrição não publica conteúdo. A síntese de voz gera um WAV privado, ligado ao activo da tarefa e visível na biblioteca; não publica nem envia conteúdo.

Controlos de produção: `GEMINI_BILLING_MODE=free`, `GEMINI_PAID_OVERAGE_DISABLED=true` e `GEMINI_TRANSCRIPTION_FREE_QUOTA_CONFIRMED=true`; Z.AI usa apenas `glm-4.7-flash`, `glm-4.5-flash` e `glm-4.6v-flash`, com overage pago bloqueado. OpenRouter, Nano Banana externo e endpoints de geração continuam desactivados.

Documentação oficial: [Gemini 3.5 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite), [Gemini audio understanding](https://ai.google.dev/gemini-api/docs/audio), [Gemini speech generation](https://ai.google.dev/gemini-api/docs/speech-generation), [preços Gemini](https://ai.google.dev/gemini-api/docs/pricing), [Z.AI GLM-4.6V](https://docs.z.ai/guides/vlm/glm-4.6v), [preços Z.AI](https://docs.z.ai/guides/overview/pricing).
