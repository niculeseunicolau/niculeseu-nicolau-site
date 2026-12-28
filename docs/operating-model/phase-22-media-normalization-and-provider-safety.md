# Fase 22 — normalização multimédia e segurança dos pedidos IA

## Objectivo
Separar o ficheiro original, a cópia preparada para análise e a chamada ao modelo. A Biblioteca conserva o original e indica claramente quando a análise foi encaminhada ou quando o ficheiro ficou apenas armazenado.

## Limites de visão aplicados
- Imagens enviadas ao GLM-4.6V-Flash: JPEG/JPG ou PNG, até 5 MB por imagem e até 6000 × 6000 píxeis. O browser fornece dimensões auxiliares, mas o Worker mede novamente os bytes armazenados (JPEG SOF ou PNG IHDR) imediatamente antes da chamada. Os metadados enviados pelo cliente nunca substituem esta verificação; dimensões ausentes, inválidas ou acima do limite bloqueiam a inferência.
- WebP, GIF, AVIF, JPEG/PNG grandes ou acima da dimensão indicada são preservados no formato original. O navegador prepara uma cópia JPEG até 5 MB e 6000 px; a cópia é ligada ao original como derivado.
- GIF é analisado como imagem fixa do primeiro quadro; o original animado é preservado.
- Vídeo: MP4, MOV ou MKV, até 200 MB, enviado ao modelo por URL assinada. O Worker não converte nem recompõe o vídeo.
- PDF: transmitido por URL assinada no bloco de ficheiro (`type: file_url` e `file_url.url`), sem misturar blocos multimodais de outro tipo no mesmo pedido.
- DOCX, XLSX, PPTX e JSONL: transmitidos por `file_url` com URL assinada; o validador confirma a assinatura ZIP dos formatos Office e a estrutura UTF-8/JSONL antes da análise.
- TXT, Markdown e CSV até ao limite de ingestão suportado pela aplicação são lidos como texto e limitados a 30 000 caracteres no contexto enviado.
- MP3, WAV, M4A, AAC, OGG e FLAC podem ser armazenados e reproduzidos na Biblioteca. A transcrição usa Gemini 3.5 Flash-Lite apenas quando a credencial, quota gratuita do fornecedor e do modelo, modo de facturação `free`, bloqueio de overage e aceitação da política de dados estão confirmados. Não activar Whisper pago.

## Estado operacional
- `stored_only`: o original está guardado, mas falta conversão suportada, ou não há transcrição gratuita.
- `queued`: a análise foi encaminhada para a fila de trabalho.
- `needs_review`: resultado da análise aguarda revisão.
- Os estados e a razão de não análise ficam em `metadata_json` e aparecem na Biblioteca mesmo depois de actualizar a página.
- Quando a normalização não é possível, o ficheiro continua disponível; a interface não inventa uma análise nem cria tarefas sem conteúdo válido.

## Gate de privacidade para visão multimédia
- A análise de imagem, vídeo e documentos usa Z.AI `glm-4.6v-flash`.
- A chamada só é elegível quando estão simultaneamente confirmados: credencial, quota gratuita do fornecedor, modo `free`, overage desactivado, quota gratuita específica do modelo e `ZAI_FREE_TIER_DATA_POLICY_ACCEPTED=true`.
- A aceitação da política de tratamento de dados é um gate independente da existência da chave e do preço gratuito. Enquanto estiver `false`, `media.inspect` não é anunciado aos agentes e o executor rejeita chamadas directas antes do POST ao fornecedor.
- O estado é exposto pela IA Mãe em `media_capabilities.vision_analysis`; `blocked_data_policy` não significa indisponibilidade técnica do endpoint, mas ausência de autorização para enviar dados privados.

## Geração versus análise
- Analisar um ficheiro existente não equivale a gerar um novo ficheiro. GLM-4.6V é utilizado para análise de imagens/vídeos/documentos, não para renderização de vídeo.
- Geração de imagem permanece desactivada: `MEDIA_MODELS.image=null`; Nano Banana só pode ser activado após quota/créditos gratuitos e protecção de overage comprovados.
- Geração de vídeo não tem adaptador de renderização operacional. `media.prepare_video` prepara instruções/pacote de produção; não cria um vídeo final.
- Síntese de áudio usa Gemini `gemini-3.8-flash-lite-tts`, mas exige quota gratuita específica, política de dados aceite, overage desactivado e validação integral do armazenamento antes de consumir quota.

## API de inferência
- As chamadas POST a fornecedores não repetem automaticamente respostas 5xx, timeout ou erro de rede, porque a API não fornece garantia de idempotência para essas operações.
- 429 explícito pode ser repetido, respeitando `Retry-After` e o limite de tentativas.
- Métodos HTTP idempotentes mantêm retry limitado com backoff e jitter.
- Os erros seguem para health metrics e circuit breaker; falhas de provider não são escondidas como sucesso.

## Preservação, armazenamento e custo
- O original não é substituído pela cópia JPEG.
- Derivados usam `parent_asset_id` e `is_derived` e não geram fluxos duplicados.
- O armazenamento seleccionado em produção é Backblaze B2 via API S3 compatível. R2 não está ligado como bucket de media nesta configuração.
- As escritas B2 permanecem bloqueadas enquanto `B2_STORAGE_USAGE_VERIFIED=false`; é necessária a reconciliação de todos os buckets, versões retidas e delete markers antes de declarar quota disponível. Limpeza multipart automática permanece desactivada.
- A migration 0026 está aplicada em produção. A configuração de B2 existe, mas a escrita de novos activos e a síntese que dependa dela não podem ser declaradas operacionais até a verificação de utilização ser concluída.

## Critérios de aceitação
1. A cópia enviada para visão cumpre formato, tamanho e dimensões.
2. A análise de vídeo usa URL e não Base64.
3. PDF usa URL e não é combinado com imagem/vídeo no mesmo pedido.
4. Áudio não acciona o provider de visão ou transcrição paga.
5. Original e estado de análise permanecem visíveis após refresh.
6. Chamadas POST de inferência não são repetidas em falhas ambíguas.
7. Testes runtime cobrem formatos não suportados, imagens grandes, derivados, áudio, vídeo, PDF e política de retry.
8. A análise de visão fica bloqueada sem aceitação explícita da política de dados da Z.AI; nenhum POST externo ocorre nesse estado.
9. Geração de imagem, renderização de vídeo, transcrição, síntese e armazenamento são classificados separadamente; preparação de um pacote não conta como renderização.