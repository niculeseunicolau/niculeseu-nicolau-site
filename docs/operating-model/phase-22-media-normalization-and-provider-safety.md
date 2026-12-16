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
- MP3, WAV, M4A, AAC, OGG e FLAC podem ser armazenados e reproduzidos na Biblioteca. Não são enviados para transcrição automática enquanto não houver um serviço ASR comprovadamente gratuito; não activar Whisper pago.

## Estado operacional
- `stored_only`: o original está guardado, mas falta conversão suportada, ou não há transcrição gratuita.
- `queued`: a análise foi encaminhada para a fila de trabalho.
- `needs_review`: resultado da análise aguarda revisão.
- Os estados e a razão de não análise ficam em `metadata_json` e aparecem na Biblioteca mesmo depois de actualizar a página.
- Quando a normalização não é possível, o ficheiro continua disponível; a interface não inventa uma análise nem cria tarefas sem conteúdo válido.

## API de inferência
- As chamadas POST a fornecedores não repetem automaticamente respostas 5xx, timeout ou erro de rede, porque a API não fornece garantia de idempotência para essas operações.
- 429 explícito pode ser repetido, respeitando `Retry-After` e o limite de tentativas.
- Métodos HTTP idempotentes mantêm retry limitado com backoff e jitter.
- Os erros seguem para health metrics e circuit breaker; falhas de provider não são escondidas como sucesso.

## Preservação e custo
- O original não é substituído pela cópia JPEG.
- Derivados usam `parent_asset_id` e `is_derived` e não geram fluxos duplicados.
- Não há transcrição de áudio, chamadas a modelo pago, publicação, envio WhatsApp ou outra acção externa.
- A migration 0026 está aplicada em produção. O fluxo continua dependente do binding R2 privado, que não foi criado nem activado; a funcionalidade de upload permanece bloqueada.

## Critérios de aceitação
1. A cópia enviada para visão cumpre formato, tamanho e dimensões.
2. A análise de vídeo usa URL e não Base64.
3. PDF usa URL e não é combinado com imagem/vídeo no mesmo pedido.
4. Áudio não acciona o provider de visão ou transcrição paga.
5. Original e estado de análise permanecem visíveis após refresh.
6. Chamadas POST de inferência não são repetidas em falhas ambíguas.
7. Testes runtime cobrem formatos não suportados, imagens grandes, derivados, áudio, vídeo, PDF e política de retry.