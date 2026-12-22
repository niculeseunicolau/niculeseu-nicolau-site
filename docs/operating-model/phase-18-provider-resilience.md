# Fase 18 — Robustez dos fornecedores de IA e pesquisa

## Política actualizada — 21-12-2026
- O runtime só chama fornecedores que passam credencial, modelo permitido, quota gratuita, billing/overage e política de dados.
- STANDARD: Gemini `gemini-3.5-flash-lite`, Z.AI `glm-4.7-flash`, OpenRouter `z-ai/glm-5.3:free`. ADVANCED: Gemini `gemini-3.8-flash`, Z.AI `glm-4.5-flash`, OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free`.
- Gemini 4 Hydrogen não está permitido. Groq foi removido do runtime/fallback. Workers AI permanece gated off.
- Tavily Search/Extract usa primeiro keyless sem API key, sujeito a fair-use; a chave de conta só pode ser usada com quota gratuita e overage bloqueado confirmados.
- Nenhum fornecedor de inferência foi testado externamente nesta execução; não marcar como operacional. As flags de quota/billing de Gemini e Z.AI na configuração versionada foram colocadas em `false/unknown` e o verificador independente foi desactivado (limite zero), até confirmação efectiva do plano/overage da conta.

- OpenRouter é fornecedor de reserva nos dois canais através de `openrouter/free`; o runtime rejeita qualquer identificador diferente do router gratuito e bloqueia chamadas sem política de não cobrança confirmada. A quota gratuita está sujeita ao limite publicado de 50 pedidos/dia e 20/minuto.

## Robustez de pedidos
- Cliente HTTP comum com timeout, retry limitado, backoff exponencial, jitter e respeito por Retry-After.
- Retry apenas para erros transitórios (408, 425, 429, 500, 502, 503 e 504) e falhas de rede/timeout.
- Erros de autenticação, permissão, modelo inexistente e pedidos inválidos não são repetidos.
- O fallback de modelos Gemini mantém-se separado do retry HTTP.
- O fluxo Tavily usa Search/Extract keyless primeiro. Erros comuns keyless não activam a chave de conta; fallback de conta exige quota gratuita e overage bloqueado.

## Circuit breaker persistente
- Migration 0027 cria provider_health por fornecedor/canal.
- Quatro falhas consecutivas abrem o circuito durante 90 segundos; sucesso fecha o circuito e limpa a sequência de falhas.
- O estado é persistido em D1 e aparece na página Integrações.
- O circuito de saúde falha fechado quando a tabela/consulta D1 não está disponível; não se permite fallback sem estado de saúde fiável.

## Teste de ligação
- O botão Testar ligação envia um pedido real e mínimo apenas a fornecedores elegíveis.
- Os testes não tentam activar fornecedores bloqueados nem ultrapassar quotas.
- O resultado e o estado do circuito são apresentados na interface.

## Configuração
- Variáveis: AI_CIRCUIT_BREAKER_FAILURES=4 e AI_CIRCUIT_BREAKER_COOLDOWN_SECONDS=90.
- Não são criadas novas chaves nem alteradas credenciais. As secrets existentes permanecem no Cloudflare.
- Migration 0027 foi aplicada em produção em 16-12-2026 depois do restauro isolado e da validação das migrações 0022–0027.


## Canais multimédia e ledger de saúde

O esquema persistente `provider_health` aceita os canais `standard`, `advanced` e `vision`. Os nomes funcionais `transcription` e `tts` não são valores válidos nessa coluna: o Worker normaliza transcrição para `standard` (Gemini 3.5 Flash-Lite) e TTS para `advanced` (Gemini 3.8 Flash-Lite TTS) antes de ler ou escrever o circuit breaker. Isto evita falhas silenciosas de persistência e mantém o bloqueio de fornecedor partilhado com o respectivo canal de execução.


### Gates de custos — configuração versionada em 21-12-2026

A configuração normal e preview mantém Gemini e Z.AI em `freeQuota=false`, `billing=unknown` e `paidOverageDisabled=false` até confirmação efectiva do plano e dos limites da conta. Os modelos permanecem no registry, mas não podem ser chamados. A quota por modelo Gemini 3.8, transcrição e TTS também está desactivada. OpenRouter e Workers AI continuam sem elegibilidade confirmada. O verificador independente está desactivado e com limite diário zero. A configuração não altera o painel/billing dos fornecedores; apenas impede que o Worker use essas rotas por engano.
