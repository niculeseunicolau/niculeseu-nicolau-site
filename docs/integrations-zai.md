# Integração Z.AI — Pechoty

## Modelos e encaminhamento

- STANDARD: `glm-4.7-flash` — trabalho corrente, pesquisa e síntese.
- ADVANCED: `glm-4.5-flash` — raciocínio e tarefas de maior complexidade.
- Visão e documentos: `glm-4.6v-flash` — análise multimodal; não é usado como modelo de texto por defeito.

A tabela oficial de preços da Z.AI apresenta GLM-4.7-Flash, GLM-4.5-Flash e GLM-4.6V-Flash como Free nas colunas de entrada, entrada em cache, armazenamento em cache e saída. Free não significa uso ilimitado: limites de pedidos, concorrência e tamanho devem ser confirmados no painel da conta.

## Preparação externa da credencial

1. Criar uma conta e uma Standard API Key no portal Z.AI.
2. Guardar a chave no Cloudflare Worker `niculeseu-company-api` como Secret com o nome exacto `ZAI_API_KEY`.
3. Não colocar a chave em `wrangler.toml`, HTML, JavaScript público, GitHub, mensagens ou D1.
4. Executar o teste Z.AI em Integrações.
5. Confirmar no painel Z.AI as quotas/limites do plano e só então activar as flags de elegibilidade do modelo exacto.

Comandos alternativos via Wrangler:

```bash
wrangler secret put ZAI_API_KEY
```

## Flags de segurança

O Worker só encaminha pedidos Z.AI quando:
- `ZAI_API_KEY` existe;
- `ZAI_BILLING_MODE=free`;
- `ZAI_FREE_QUOTA_CONFIRMED=true`;
- a flag de quota do modelo solicitado está activa.

As flags por modelo são `ZAI_MODEL_GLM_47_FLASH_FREE_CONFIRMED`, `ZAI_MODEL_GLM_45_FLASH_FREE_CONFIRMED` e `ZAI_MODEL_GLM_46V_FLASH_FREE_CONFIRMED`. Permanecem desactivadas por defeito até verificação da quota e configuração da conta. Não existe fallback pago.

## Referências oficiais

- Pricing: https://docs.z.ai/guides/overview/pricing
- Quick start e API key: https://docs.z.ai/guides/overview/quick-start
- Chat Completions: https://docs.z.ai/api-reference/llm/chat-completion
- GLM-4.6V: https://docs.z.ai/guides/vlm/glm-4.6v
- File Upload: https://docs.z.ai/api-reference/agents/file-upload
- Audio Transcriptions: https://docs.z.ai/api-reference/audio/audio-transcriptions
