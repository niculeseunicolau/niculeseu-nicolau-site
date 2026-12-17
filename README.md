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

Pages: produção em `https://niculeseu-nicolau-site.pages.dev`, com deploy automático a partir de `main`; última publicação verificada em 17-12-2026 com estado `success` (os IDs são efémeros e devem ser consultados no Cloudflare). Worker: versão 212 (`af193dd6-5b9e-4707-b28d-b57592511378`), 100% do tráfego; consultar o Cloudflare para o deployment actual. D1: 60 tabelas, 12 agentes activos, 15 tarefas (8 concluídas, 2 falhadas, 5 pendentes), 5 templates de pipeline; migrations 0021–0027 aplicadas. R2 continua por activar. Um deployment publicado não significa que todas as integrações externas estejam activas.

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

### Ordem de fornecedores e canais

A direcção operacional definida é Gemini como IA Mãe, Groq como segundo fornecedor e Z.AI como terceiro fornecedor. Workers AI permanece como rota de reserva adicional no código; a última IA suplente dedicada ainda não está configurada. A ordem de fallback só pode operar quando credencial, modelo exacto, quota gratuita e política de custo estiverem confirmados.

O botão **Testar ligação** usa o canal `advanced` por defeito para validar o modelo principal (Gemini `gemini-3.8-flash`) e aceita `standard` quando explicitamente indicado. Este teste continua bloqueado enquanto a elegibilidade gratuita do fornecedor não estiver confirmada.

A integração Z.AI usa a API de Chat Completions:

| Canal / finalidade | Modelo |
|---|---|
| Texto corrente, STANDARD | `glm-4.7-flash` |
| Texto avançado, ADVANCED | `glm-4.5-flash` |
| Visão e ficheiros | `glm-4.6v-flash` |

A tabela oficial da Z.AI apresenta estes três modelos como gratuitos nas colunas de entrada, entrada em cache, armazenamento em cache e saída. Gratuito não significa ilimitado: a conta continua sujeita a quotas, concorrência, limites de ficheiro e políticas de utilização. A documentação de GLM-4.6V anuncia entrada multimodal para imagem, vídeo, texto e ficheiros, com contexto de 128K. Fontes oficiais: [preços Z.AI](https://docs.z.ai/guides/overview/pricing), [Chat Completions](https://docs.z.ai/api-reference/llm/chat-completion) e [GLM-4.6V](https://docs.z.ai/guides/vlm/glm-4.6v).

**Estado da credencial:** `ZAI_API_KEY` ainda não existe nos bindings do Worker. Quando for disponibilizada, deve ser adicionada como Secret no Worker `niculeseu-company-api`, nunca em código, HTML, `wrangler.toml`, GitHub, D1 ou navegador. As flags de quota gratuita Z.AI estão configuradas, mas não existe chamada real validada sem a chave.

### Outros fornecedores

- Gemini e Groq têm secret bindings presentes, mas billing/quota continuam `unknown` e as flags de gratuitidade estão `false`; a política de dados da Gemini também não foi aceite. Workers AI tem binding `AI`, mas quota gratuita e ausência de overage não estão confirmadas. Nenhum dos três é elegível para execução neste momento.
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

**Estado de produção:** as migrations `0025` e `0026` e as tabelas de assets/biblioteca estão aplicadas em D1. Upload, pré-visualização e remoção continuam bloqueados porque R2 está desactivado na conta e não existe binding `MEDIA_BUCKET`. Não activar R2 sem aprovação financeira expressa e controlo verificável de overage; os limites incluídos não garantem custo máximo zero. Os registos antigos são preservados.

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
| `0022_public_repository_read_tool` | Ferramenta segura de leitura de repositório; 6 grants activos | Aplicada e verificada |
| `0023_provider_usage_daily_telemetry` | Telemetria diária de utilização dos fornecedores | Aplicada; 0 registos de uso até agora |
| `0024_reusable_production_pipelines` | Modelos e execuções de pipelines; 5 templates activos | Aplicada e verificada |
| `0025_owned_media_assets` | Propriedade e gestão dos assets multimédia | Aplicada; 0 assets registados |
| `0026_unified_media_library` | Biblioteca multimédia, análises e rascunhos por canal | Aplicada e verificada |
| `0027_provider_resilience` | Estado persistente de saúde e circuit breaker | Aplicada; sem eventos de saúde registados |

**Estado actual do esquema:** o ledger de produção confirma as migrations `0022` a `0027` aplicadas em 16-12-2026. A D1 de produção contém 60 tabelas, 12 agentes activos, 15 tarefas e 5 templates de pipeline. A D1 de preview/restore-test não é uma cópia restaurada de produção e não deve ser tratada como backup.

**Backup e recuperação D1:** foi criada a base isolada `niculeseu-company-crm-restore-20261217`, separada da produção e das duas bases de recuperação anteriores. A cópia lógica directa validou 59 tabelas, 12 agentes, 15 tarefas, 59 eventos, 25 registos de migration e `PRAGMA foreign_key_check` sem violações; as contagens de todas as tabelas coincidiram com a origem. A exportação SQL oficial também foi concluída e produziu um URL assinado temporário, mas o ficheiro ainda não foi descarregado para arquivo durável. O restauro validado é uma cópia lógica D1-a-D1, não uma importação do ficheiro SQL.


O dispatcher usa um **five-minute Cron Trigger** (`*/5 * * * *`); o Worker restringe a execução dos agentes à janela operacional e valida as dependências de cada tarefa.

## Resiliência das APIs

A Fase 18 adiciona um cliente HTTP partilhado com timeout, retry limitado, backoff exponencial, jitter e respeito por `Retry-After`. Erros de autenticação, autorização, modelo inexistente e payload inválido não são repetidos. Pedidos POST ambíguos não são repetidos automaticamente para evitar duplicação de execução ou consumo; o comportamento é conservador para não produzir custos inesperados.

O circuit breaker persistente usa a tabela `provider_health` da migration `0027_provider_resilience`, já aplicada em produção. O registo operacional confirma dois testes reais bem-sucedidos em 12-12-2026 (Gemini `gemini-3.8-flash` e Workers AI `@cf/meta/llama-3.3-70b-instruct-fp8-fast`). Os três testes de 15-12-2026 para Gemini, Groq e Workers AI foram bloqueados antes da chamada externa por política gratuita não confirmada. Z.AI, OpenRouter e Tavily ainda não têm teste real registado. As tabelas `provider_health` e `provider_usage_daily` permanecem sem registos, pelo que não há telemetria recente que comprove a operação actual.

**Estado de integrações:** Gemini 3.8 e Groq continuam bloqueados por quota gratuita não confirmada; Z.AI, OpenRouter e Tavily estão configurados, mas aguardam teste real. O painel suporta teste explícito de modelo/canal e valida a quota antes da chamada. A marca Pechoty tem Facebook, Instagram, Pinterest, TikTok e YouTube ligados ao Metricool. A API directa Metricool está disponível apenas nos planos Advanced/Custom; o MCP funciona também no Free. Por isso, a execução sem subscrição permanece no conector MCP/manual handoff com aprovação humana; o Worker não publica directamente. R2 mantém-se desligado; o adaptador B2 está preparado, mas aguarda bucket e chave privados.

## Armazenamento privado e custo zero

O binding R2 continua opcional e não foi activado porque a conta exige método de pagamento. Foi preparado um adaptador S3-compatible para Backblaze B2: quando o binding R2 existe, ele tem prioridade; caso contrário, o Worker usa B2 se todas as variáveis e segredos estiverem configurados. A interface multimédia existente não precisa de ser reconstruída.

Backblaze anuncia os primeiros 10 GB de armazenamento sempre gratuitos, transacções API das classes A/B/C sem custo e saída gratuita até 3 vezes o armazenamento médio mensal. A Backblaze também declara que o registo B2 pode ser iniciado sem cartão de crédito. A entrega de ficheiros Pechoty passa pelo Worker Cloudflare, parceiro indicado pela Backblaze para saída gratuita. O adaptador utiliza operações S3 de leitura, escrita, multipart e eliminação; não expõe o bucket publicamente.

O sistema bloqueia novos uploads B2 quando os registos de media atingem 8 GiB, deixando uma margem adicional face aos 10 GB gratuitos. Este limite é uma salvaguarda da aplicação baseada nos registos D1; não substitui os limites e condições do fornecedor.

**Activação pendente de conta:** criar uma conta B2, activar B2 Cloud Storage, criar um bucket privado e uma Application Key restrita a esse bucket. Configurar no Worker as variáveis `B2_S3_ENDPOINT`, `B2_REGION`, `B2_BUCKET_NAME` e os segredos `B2_KEY_ID`, `B2_APPLICATION_KEY`. A chave deve ter permissões de leitura, escrita e eliminação. Nenhuma credencial é incluída no repositório.

O adapter está implementado e coberto por testes com respostas S3 simuladas; não foi possível executar uma chamada real B2 porque ainda não existe bucket nem chave da conta Pechoty.

A API pública do Metricool não está disponível nos planos Free/Starter; exige Advanced ou Custom. O MCP oficial está disponível em qualquer plano, incluindo Free. A integração directa Worker–Metricool só deve ser activada se existir uma credencial de API obtida num plano elegível; não se deve colocar uma credencial pessoal ou simular uma API gratuita.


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

- **17 — Biblioteca multimédia:** migrations D1 0025/0026 aplicadas; utilização de ficheiros bloqueada até R2 ser activado com política de custo aprovada.
- **18 — Resiliência de fornecedores:** retry, timeout e circuit breaker persistente implementados; migration 0027 aplicada. Falta validar falhas reais de fornecedores elegíveis.
- **22–27 — Fecho de persistência:** ledger e tabelas confirmados em produção; health endpoint agora verifica migrations, tabelas, grants e templates.
- **Descodificação de APIs:** parsers Gemini, Groq, Z.AI e Workers AI endurecidos; Gemini `thought` parts são excluídas e os formatos de usage são normalizados.
- **19 — Navegação por áreas:** navegação agrupada em espaços de trabalho.
- **20 — Espaços unificados:** sete áreas principais e separadores contextuais, mantendo as 16 secções.
- **21 — Centro de Comando:** prioridades operacionais derivadas de indicadores reais da D1 e configuração do Worker, encaminhando o Fundador para a acção correcta.

A plataforma é liderada pelo Fundador. Uma funcionalidade só é considerada operacional quando o seu caminho completo — interface, API, permissões, persistência, auditoria, recuperação e validação — estiver comprovado.
