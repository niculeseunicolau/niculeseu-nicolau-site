# P0 Sprint de estabilização — evidência de auditoria (2026-12-27)

## Âmbito e limites

Auditoria read-only do repositório, GitHub, Cloudflare Workers, Pages e ledgers D1. Não foram executados deploys, migrations, alterações de dados, alterações de secrets, publicações, pagamentos ou operações de escrita em serviços externos nesta sessão. O deployment de produção associado ao merge do PR #157 já constava no estado da Cloudflare quando consultado.

## Repositório e branches

- Repositório: `niculeseunicolau/niculeseu-nicolau-site`.
- Branch local: `docs/p0-operational-reconciliation-20261222`.
- HEAD local: `23f938ff629f2b2cb9a64ffb60abf8b7ed008a11`.
- `main` local: `0b670281c91e6c8fb942cceaf9c05c835ce4cf75`.
- A branch local está 12 commits à frente e 0 atrás de `main` local.
- A pesquisa GitHub não encontrou a branch local; a comparação do SHA local pela API devolveu 404. Os 12 commits não estão confirmados como publicados no remoto.
- Working tree sem alterações antes da criação deste relatório.

## Validação local

- `bash scripts/final-validation.sh`: exit 0.
- Sintaxe de todos os `worker/*.js`, `app.js`, JavaScript inline de `admin.html`, `wrangler.toml` e shell: aprovada.
- Node.js: 295 testes, 295 aprovados, 0 falhas.
- Python: a suite do script usa `unittest discover`; terminou com exit 0. As fontes Python também passaram na análise AST.
- `python3 -m pytest` não está disponível neste ambiente; não foi instalada nenhuma dependência.
- `git diff --check`: aprovado.

## GitHub / PR #157

- PR #157 `security: suspend public lead intake pending legal readiness` está merged.
- Merge commit: `b76da61b5753f4608bf3f80a3a437d843ea91778`.
- Workflow `Pechoty platform validation` no commit `0b670281c91e6c8fb942cceaf9c05c835ce4cf75`, evento push, run 1988: `completed / success`.
- O conteúdo do PR mantém o intake público fechado até prova de prontidão jurídica e aprovação explícita do Fundador.

## Cloudflare — estado observado

- Pages project: `niculeseu-nicolau-site`, ligado ao GitHub e à branch de produção `main`.
- Último Pages deployment observado: `production`, sucesso, commit `b76da61b5753f4608bf3f80a3a437d843ea91778`, criado em `2026-12-27T20:08:35Z`.
- A configuração Pages indica `preview_deployment_setting: none`; os deployments de preview do PR #157 aparecem como `skipped` com `preview_deployments_disabled`.
- Workers existentes: `niculeseu-company-api` e `niculeseu-nicolau-site`.
- Ambos apresentam deployment recente a 100%, em `2026-12-27T20:09Z`. Esta observação não identifica, por si só, o conteúdo exacto do bundle nem valida todos os bindings/runtime.

## D1 — divergência confirmada

- Produção `niculeseu-company-crm` (`fb7a2b4b-5b92-4d2c-8eb5-4b2f875bfa77`): 44 registos em `d1_migrations`.
- Preview `niculeseu-company-crm-restore-20261217` (`5dbbc6e1-3c1e-4203-84fd-5c0ef35b98ef`): 28 registos em `d1_migrations`.
- Produção inclui os registos até `0046_founder_advisor_manual_only`, incluindo `0038_free_audio_synthesis`, `0030_specialist_agents_and_workflows`, `0042_openrouter_free_request_guard`, `0043_audio_synthesis_catalog_reconciliation`, `0044_whatsapp_inbound_webhook` e `0045_b2_storage_write_lock`.
- Preview termina em `0041_platform_service_catalog`; não contém os registos 0030–0040 (excepto os IDs anteriores já existentes até 0029) nem 0042–0046.
- O inventário local de ficheiros SQL contém 47 ficheiros, IDs duplicados 0003 e 0017, e não contém o ficheiro `0038_free_audio_synthesis.sql`, embora o ledger de produção tenha esse ID. O histórico de migrações inclui baseline histórico `baseline_verified_pre_0004`; os IDs duplicados antigos não devem ser renumerados nem reaplicados sem reconciliação documental.
- As tabelas de produção incluem `agent_automation_runs`, `agent_automation_schedules`, `retention_runs`, `openrouter_request_reservations` e `b2_storage_write_locks`, que não aparecem no inventário de tabelas do preview.
- Não executar migrations no preview nem em produção como resposta automática a esta divergência. O preview tem dados operacionais e precisa de política de sanitização/isolamento e plano de reconstrução aprovado.

## Bloqueios e decisões necessárias

1. A branch local com 12 commits não está disponível no remoto; não fazer push/PR sem a autorização correspondente.
2. Preview D1 está atrasado e contém dados operacionais identificáveis por categoria; não copiar, apagar ou sanitizar automaticamente.
3. O intake público permanece suspenso até identidade jurídica do controlador, avisos de privacidade, transferências/fornecedores e processo de direitos/retention estarem validados e aprovados.
4. Não declarar Cloudflare Access, Google OAuth ou conformidade legal como implementados sem evidência separada.

## Próxima sequência técnica

- Reconciliar branch local com o remoto por SHA completo e workflow/commit exactos, sem sobrescrever os 12 commits.
- Produzir mapa de migrations (ficheiro, ID, checksum, ledger por ambiente) e plano de reconstrução isolada do preview; não executar.
- Verificar bindings e configuração efectiva dos Workers por leitura, sem obter valores de secrets.
- Continuar revisão de autenticação/autorização, CRM, execução de ferramentas e integrações com testes focados.

## Revisão complementar P1–P7 (2026-12-27)

### P0 — preview exposure: discrepância crítica

A leitura directa da API de arquitectura Cloudflare, às 20:33 UTC, mostra `previews: enabled` e um endpoint de preview activo para **ambos** `niculeseu-company-api` e `niculeseu-nicolau-site`. Isto contradiz a expectativa criada pelos comentários anteriores de que Worker Preview URLs tinham sido desactivados. A configuração Pages `preview_deployment_setting: none` não desactiva os previews dos Workers. Os previews apontam, segundo o `wrangler.toml` local, para D1 de preview, mas essa base contém dados operacionais e tem schema atrasado. Não foi feita alteração Cloudflare nesta sessão. A desactivação efectiva de Worker Preview URLs é bloqueio P0 externo e requer uma alteração de configuração Cloudflare; não se pode declarar isolamento de preview resolvido.

### P1 — identidade e autenticação

- Código implementa contas administrativas email/password, PBKDF2, TOTP, códigos de recuperação de uso único, sessões com cookie `HttpOnly; Secure; SameSite=Lax`, duração de 14 dias e invalidação de sessões após recuperação de password.
- Testes cobrem MFA obrigatório, identidade de sessão, recovery e negação por omissão.
- Google OAuth / OIDC não foi encontrado no código/configuração. Não foi implementado nem validado. Requer decisão de arquitectura e credenciais OAuth/consentimento do titular; não se inventaram client IDs ou secrets.
- MFA e sessão foram revistos estaticamente e em testes locais; não foi executado login real em produção nem alterada qualquer conta.

### P2 — APIs

- O Worker define CORS para a origem exacta `https://niculeseu-nicolau-site.pages.dev`; as rotas normais rejeitam pedidos sem essa origem ou com origem diferente. `POST`/`PATCH` exigem JSON e limitam o corpo a 64 KiB (12 KiB para contacto).
- A autorização administrativa exige sessão verificada e permissão da rota; rota/método não registados falham fechados.
- Login aplica limite de cinco falhas em 15 minutos; contacto e webchat têm limites próprios. Webhook WhatsApp é tratado antes do gate de Origin e exige assinatura Meta verificada (coberto por testes).
- Não foi identificado mecanismo independente de token CSRF; a defesa observada é a validação estrita de Origin + cookie SameSite=Lax. Isto deve ser documentado como controlo actual, não certificado como protecção CSRF universal.
- Scan local simples de atribuições de credenciais não encontrou segredos literais em ficheiros de código rastreados; não há `gitleaks`, `trufflehog` ou `semgrep` instalado. Não equivale a uma varredura histórica completa de todos os blobs Git nem a um scanner especializado.

### P3 — privacidade e conformidade

- `privacidade.html` e `termos.html` declaram expressamente que são documentos de trabalho e têm placeholders para denominação jurídica, forma jurídica, NIF, endereço e dados de registo/licença.
- O próprio aviso exige confirmação de formalidades APD, contratos de subcontratação, locais de tratamento e transferências internacionais. Não existe evidência suficiente para certificar conformidade RGPD/APD/legislação angolana.
- O formulário público permanece suspenso pelo gate do PR #157. Não reactivar.

### P4 — CRM e dados

- Há testes locais para deduplicação de leads, consentimento, isolamento de workspace, retenção, auditoria, WhatsApp e preservação de histórico.
- A política de retenção codificada é de 30 dias para dados operacionais elegíveis, com exclusões para auditoria/obrigações e trabalho activo.
- Não foram feitas escritas ou leituras de conteúdo pessoal de leads/conversas nesta auditoria. A base Preview tem dados operacionais e não está apta a ser tratada como ambiente de teste limpo.
- Não foi executado restauro de backup. Os ficheiros SQL locais são artefactos históricos e não comprovam, por si só, que existe backup recente, íntegro e restaurável na Cloudflare.

### P5 — agentes e automações

- O repositório contém IA Mãe, dispatcher/scheduler, aprovação de planos, execução de ferramentas, verificação independente, idempotência, recuperação e limites de permissão; testes Node/Python exercitam os contratos principais.
- O cron observado na configuração é `*/5 * * * *`. O diagrama Cloudflare confirma schedule configurado, não prova execução bem-sucedida, taxa de conclusão ou resultados reais recentes.
- Não foram criadas tarefas reais, não foram executadas automações em produção e não foram aprovados agentes/planos nesta sessão.

### P6 — integrações e custos

- O código e os testes cobrem Gemini, Z.AI, OpenRouter, Tavily, Cloudinary e Backblaze B2; há gates explícitos de quota gratuita/overage e bloqueios de escrita B2.
- Os valores de secrets não foram consultados. Não foram efectuadas chamadas de teste a fornecedores, uploads, downloads, transcrições ou gerações que possam consumir quota, transmitir dados ou criar custos.
- Portanto, a integração de código está testada localmente, mas a operacionalidade real, quotas gratuitas, políticas de dados, credenciais e conectividade de cada fornecedor não está certificada nesta Sprint.

### P7 — qualidade e produção

- `bash scripts/final-validation.sh` terminou com exit 0: 295 testes Node aprovados, 333 testes Python `unittest` aprovados, sintaxe JS/HTML/TOML e shell aprovada, AST Python aprovada e `git diff --check` aprovado.
- Não existe `package.json`, configuração de bundler, ESLint ou TypeScript no projecto; por isso não há comandos npm build/lint/typecheck aplicáveis identificados. A validação actual é a gate própria do repositório, não um build de produção.
- GitHub CI do commit de produção consultado terminou em sucesso. O review automatizado anterior do PR #157 não concluiu por limite de utilização; não é certificado como revisão concluída.
- Não foi feito deploy, merge, migration, alteração de dados, alteração de secrets ou chamada paga nesta sessão.

## Correcções de inventário

- Existem 47 ficheiros SQL, 45 IDs numéricos distintos e duas colisões históricas (`0003` e `0017`).
- O ficheiro `0038_free_audio_synthesis.sql` não está presente, apesar do registo no ledger de produção e referências no código/testes. Os backups locais contêm o registo do ledger e descrições, não o SQL fonte confirmado. Não reconstruir uma migration de produção por inferência.

## Fecho complementar — 2026-12-27 (reconexão e autorização do Fundador)

### P0 — Preview URLs efectivamente desactivados

- O Fundador autorizou a desactivação exclusiva de Preview URLs nos dois Workers.
- Estado anterior preservado em docs/operating-model/evidence/20261227-preview-disable/cloudflare-subdomain-before.json; cópia do Wrangler anterior em wrangler.toml.before.
- API Cloudflare confirmou depois da alteração previews: disabled em niculeseu-company-api e niculeseu-nicolau-site; os deployments mantiveram a versão activa a 100%.
- Testes HTTP externos: ambos os Version URLs conhecidos devolveram HTTP 404, código Cloudflare 1042; API de produção /health devolveu HTTP 200 e {"status":"ok"}; site Pages devolveu HTTP 200.
- wrangler.toml do niculeseu-company-api contém agora preview_urls = false. Foi confirmado que o repositório só contém esse ficheiro Wrangler. O segundo Worker é servido pelo projecto Pages e não tem configuração Wrangler independente no repositório; não foi criado um ficheiro de configuração fictício nem alterado o pipeline Pages. A configuração Pages continua com preview_deployment_setting: none. A persistência da flag Wrangler para o segundo Worker fica registada como não aplicável/sem fonte de configuração local independente, não como alteração concluída.
- Não foram alterados deployments, rotas, domínios, D1 ou secrets. Não houve deploy.

### Migrations — comparação final dos ledgers

- Produção: 44 registos; Preview: 28; 28 IDs comuns; 16 exclusivos de produção; nenhum ID exclusivo de Preview.
- Exclusivos de produção: 0030_specialist_agents_and_workflows, 0031_founder_personal_advisor, 0032_operational_retention_traffic_and_governance, 0033_traffic_attribution_and_campaigns, 0034_provider_health_openrouter, 0035_tavily_keyless_extract, 0036_async_media_generation_jobs, 0037_free_audio_transcription, 0038_free_audio_synthesis, 0039_disable_paid_gemini_tts, 0040_restore_free_gemini_tts, 0042_openrouter_free_request_guard, 0043_audio_synthesis_catalog_reconciliation, 0044_whatsapp_inbound_webhook, 0045_b2_storage_write_lock, 0046_founder_advisor_manual_only.
- IDs comuns 0028, 0029 e 0041 têm timestamps de aplicação diferentes; descrições observadas são iguais. Os checksums são nulos para a maioria dos registos comuns, pelo que não existe prova criptográfica de igualdade do SQL a partir do ledger. Não foi observado um checksum diferente entre IDs comuns.
- Risco: o Preview não tem o schema das 16 migrações recentes e contém dados operacionais. Não foi alterado nem migrado.

### Migração 0038 recuperada e validada

- Fonte original recuperada no commit GitHub 76a6bacc0ed68f8a88353e9778d54b3290d2f510.
- git hash-object migrations/0038_free_audio_synthesis.sql devolve e76d6a0536eff578a3f199223a8aa22c180fd812, idêntico ao blob SHA da fonte remota.
- O ficheiro foi reposto em migrations/0038_free_audio_synthesis.sql; SHA-256 local: 1ae14b3e3330ab2fc283c2493510e2ab5eb2dc21e966bb57340d65b4d843a774.
- O SQL foi executado apenas numa base SQLite em memória restaurada a partir do dump local; a execução terminou sem erro, manteve uma linha de ledger e uma linha de catálogo audio.synthesize, e PRAGMA integrity_check devolveu ok. Não foi aplicado em D1 Cloudflare.

### Google OAuth — decisão fechada

- Decisão do Fundador: NÃO é requisito para a arquitectura actual.
- Registada em docs/operating-model/decision-google-oauth-20261227.md.
- Não foi encontrado código OAuth excedentário; não houve remoções de código nem criação de credenciais Google.

### Privacidade — identificação declarada pelo Fundador

- O Fundador indicou que a actividade é actualmente exercida como pessoa singular, em Luanda, Angola.
- privacidade.html e termos.html foram actualizados para reflectir essa informação sem declarar sociedade comercial constituída.
- Permanecem placeholders para nome civil completo, NIF e morada exacta. A localização Luanda não foi transformada numa morada postal.
- Continuam pendentes a confirmação do enquadramento fiscal, registos/licenças eventualmente exigíveis, formalidades APD, contratos de subcontratação, transferências internacionais e revisão jurídica local.

### Backup — restauro isolado efectuado

- Dump local usado: backups/production/niculeseu-company-crm-2026-12-22.sql, 945.546 bytes, SHA-256 a6b930e1adc1b98194cb50cd1ab51f70b823ef39e8702bebd5c67af0f7a1a59a.
- Restaurado numa SQLite temporária em /tmp/pechoty-restore-20261227-n06ndud2/restore.sqlite, fora da produção.
- Resultado: PRAGMA integrity_check = ok, 67 tabelas, 40 registos no ledger. O dump é histórico e termina em 0042_openrouter_free_request_guard; não inclui 0043–0046. Logo, o restauro técnico desse dump foi bem-sucedido, mas o backup não representa o estado actual completo da produção.
- Um artefacto anterior backups/production/phase4b-local-safety/restore-check/niculeseu-company-crm-2026-12-22-p0.sqlite também passou integrity_check, com 68 tabelas e 44 registos no ledger. A sua proveniência exacta não foi revalidada nesta execução; não é tratado como backup actual certificado.
- Não foi criado D1 remoto, não foi escrito na produção e não foi feita restauração sobre qualquer base Cloudflare.

### Testes finais e saúde de produção

- bash scripts/final-validation.sh: exit 0. JavaScript/HTML/TOML/shell syntax e git diff --check aprovados; 295 testes Node aprovados; suite Python concluída com sucesso pelo script.
- Teste HTTP API de produção: /health → 200, {"status":"ok"}.
- Teste HTTP Pages: 200.
- Version URLs dos dois Workers: 404 / 1042.
- Os diagramas Cloudflare lidos após a alteração confirmaram previews: disabled nos dois Workers e versões de produção a 100%.

### Estado de publicação

- Todas as alterações de código e documentação desta fase permanecem apenas na branch local docs/p0-operational-reconciliation-20261222.
- Foi criado o commit local 5094b59dc99dd9775816a865d6d37ac507c81d4b na branch docs/p0-operational-reconciliation-20261222 para preservar o conjunto auditado. Não houve push, PR, merge ou deploy. O working tree ficou limpo.
