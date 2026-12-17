# Fase 18 — Robustez dos fornecedores de IA e pesquisa

## Política
- O runtime só chama fornecedores que passaram pela política de quota gratuita e pelo modelo permitido para o canal.
- GLM-4.7-Flash é o modelo de texto STANDARD; GLM-4.5-Flash é o modelo ADVANCED; GLM-4.6V-Flash é o modelo de visão. Gemini 3.5 Flash-Lite é o modelo STANDARD e Gemini 4 Hydrogen é o modelo ADVANCED, com thinking HIGH.
- Gemini, Groq, Workers AI e Tavily continuam bloqueados para execução enquanto a quota gratuita e a política de não cobrança não estiverem confirmadas.

- OpenRouter é fornecedor de reserva nos dois canais através de `openrouter/free`; o runtime rejeita qualquer identificador diferente do router gratuito e bloqueia chamadas sem política de não cobrança confirmada. A quota gratuita está sujeita ao limite publicado de 50 pedidos/dia e 20/minuto.

## Robustez de pedidos
- Cliente HTTP comum com timeout, retry limitado, backoff exponencial, jitter e respeito por Retry-After.
- Retry apenas para erros transitórios (408, 425, 429, 500, 502, 503 e 504) e falhas de rede/timeout.
- Erros de autenticação, permissão, modelo inexistente e pedidos inválidos não são repetidos.
- O fallback de modelos Gemini mantém-se separado do retry HTTP.
- O fluxo de pesquisa Tavily usa o mesmo cliente HTTP e não executa quando a política gratuita está bloqueada.

## Circuit breaker persistente
- Migration 0027 cria provider_health por fornecedor/canal.
- Quatro falhas consecutivas abrem o circuito durante 90 segundos; sucesso fecha o circuito e limpa a sequência de falhas.
- O estado é persistido em D1 e aparece na página Integrações.
- A indisponibilidade da tabela antes da migration não bloqueia chamadas; o registo de saúde falha em modo degradado.

## Teste de ligação
- O botão Testar ligação envia um pedido real e mínimo apenas a fornecedores elegíveis.
- Os testes não tentam activar fornecedores bloqueados nem ultrapassar quotas.
- O resultado e o estado do circuito são apresentados na interface.

## Configuração
- Variáveis: AI_CIRCUIT_BREAKER_FAILURES=4 e AI_CIRCUIT_BREAKER_COOLDOWN_SECONDS=90.
- Não são criadas novas chaves nem alteradas credenciais. As secrets existentes permanecem no Cloudflare.
- Migration 0027 foi aplicada em produção em 16-12-2026 depois do restauro isolado e da validação das migrações 0022–0027.
