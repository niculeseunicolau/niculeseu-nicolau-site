# Fase 17 — Biblioteca multimédia e fluxo editorial

## Objectivo
Unificar a entrada privada de ficheiros, a análise por agentes e a preparação de rascunhos próprios por plataforma, sem publicação automática.

## Formatos e limites implementados no código
- Imagens: JPEG, PNG, WebP, GIF e AVIF; até 50 MB. Para GLM-4.6V, o navegador cria um derivado JPEG/PNG até 5 MB quando necessário.
- Áudio: MP3, WAV, M4A/MP4, AAC, OGG, WebM e FLAC; ingestão até 250 MB. A transcrição gratuita usa Gemini 3.5 Flash-Lite, com limite de 14 MB por pedido inline; ficheiros maiores ficam guardados e exigem divisão. Groq Whisper não é utilizado.
- Vídeo: MP4, MOV e Matroska; limite de ingestão 200 MB. O adaptador GLM-4.6V aceita MP4/MOV/MKV através de URL temporário assinado.
- Documentos: PDF, DOCX, XLSX e PPTX até 100 MB; TXT/Markdown/CSV até 1 MB; JSONL validado como texto estruturado.
- Upload em partes de 10 MB para evitar enviar ficheiros grandes num único pedido.

## Fluxo de produção
1. O Fundador carrega o ficheiro.
2. O Worker valida MIME, assinatura, tamanho, identidade, propriedade e idempotência.
3. A produção usa o bucket privado Backblaze B2 `pechoty2`, com `MEDIA_STORAGE_PROVIDER=backblaze_b2`. O adaptador usa o endpoint S3 `https://s3.eu-central-003.backblazeb2.com`, região `eu-central-003`, Signature V4 e multipart; a guarda de armazenamento bloqueia novas escritas antes do limite conservador de 8 GiB.
4. PRODUCER recebe uma tarefa com acesso limitado ao asset: usa media.inspect com GLM-4.6V-Flash para imagem, vídeo, PDF ou texto; usa audio.transcribe com Gemini 3.5 Flash-Lite para áudio.
5. Após a análise, são encaminhadas tarefas dependentes para CREATOR, PRODUCER, MARKETING e COMMUNITY, com rascunhos separados para TikTok, YouTube, Instagram, Facebook e WhatsApp.
6. O Fundador edita, aprova ou rejeita cada rascunho. Aprovação interna não publica nem envia conteúdo.

## Segurança e recuperação
- Todas as rotas exigem papel Founder e media.manage.
- Os objectos não têm URL público permanente. PDF/vídeo usam URLs S3 pré-assinados, de curta duração, apenas para a chamada do modelo.
- Upload multipart é idempotente por X-Request-Id; partes são confirmadas antes de concluir o objecto.
- Falha de auditoria coloca o asset em quarentena. Falha na remoção pode ser repetida sem declarar sucesso falso.
- media.inspect só permite a PRODUCER e FOUNDER_ADVISOR ler assets ligados à própria tarefa; audio.transcribe só permite SCOUT, RESEARCH, ANALYST e PRODUCER.
- A análise trata o conteúdo recebido como dados não confiáveis; não executa instruções nele contidas.

## Configuração externa ainda necessária
- Usar o bucket privado `pechoty2`, na região `eu-central-003`, endpoint `https://s3.eu-central-003.backblazeb2.com`.
- Em **Application Keys**, usar uma chave dedicada ao bucket `pechoty2`. O diagnóstico read-only requer leitura e listagem de versões; operações de escrita/remoção exigem também permissões `writeFiles` e `deleteFiles`, mas permanecem bloqueadas até à auditoria de quota e migration 0045. O adaptador não chama List Buckets, pelo que `listAllBucketNames` não é necessário. Guardar o Key ID e a Application Key no momento da criação; o segredo só é apresentado uma vez.
- Configurar `B2_S3_ENDPOINT`, `B2_REGION` e `B2_BUCKET_NAME` como variáveis do Worker; guardar `B2_KEY_ID` e `B2_APPLICATION_KEY` como Secrets. A autenticação usa Signature V4 e HTTPS.
- O código limita o armazenamento acompanhado a 8 GiB. Esta é uma guarda da aplicação, não uma garantia de ausência de custos: confirmar também armazenamento, downloads, transacções e condições da conta Backblaze.
- A migration `0029_tigris_storage_usage` permanece preservada por histórico, mas o adaptador Backblaze não a consulta.
- GLM-4.7-Flash e GLM-4.5-Flash são modelos de texto no router; GLM-4.6V-Flash é usado separadamente para visão. A chamada de visão exige `ZAI_API_KEY`, `ZAI_FREE_QUOTA_CONFIRMED=true`, `ZAI_BILLING_MODE=free`, `ZAI_PAID_OVERAGE_DISABLED=true` e `ZAI_MODEL_GLM_46V_FLASH_FREE_CONFIRMED=true`. As flags são gates de configuração, não prova do plano nem da quota efectiva da conta.

## Limites conhecidos
- Áudio até 14 MB é transcrito por Gemini 3.5 Flash-Lite apenas quando a chave, quota do modelo, política de dados, bloqueio de overage e armazenamento privado estão confirmados. Ficheiros maiores ficam guardados sem chamada paga.
- O adaptador de imagem GLM exige JPEG/PNG até 5 MB e 6000 × 6000; o browser cria derivados para os formatos de imagem suportados pelo navegador.
- Não existe publicação automática para qualquer rede social. O fluxo termina em rascunho e aprovação humana.


## Diagnóstico Backblaze B2 independente do R2

O diagnóstico de integração do B2 é estritamente read-only: inventaria versões e marcadores com `ListObjectVersions`, valida `HeadObject` e faz uma leitura parcial de um objecto existente. Não executa `PutObject`, `DeleteObject` nem multipart. A Fase 45 adiciona lease D1 e bloqueio fail-closed às escritas; a migration `0045_b2_storage_write_lock` ainda não foi aplicada em produção. A escrita só poderá ser reactivada depois de confirmar o uso total de todos os buckets, o limite de custo, a migration e as permissões reais.

A presença de Application Key não prova permissão nem quota. O teste read-only não certifica escrita/remoção e não pode ser apresentado como teste completo de integração.

- Voz sintética: Gemini 3.8 Flash-Lite TTS, condicionada a confirmação de quota do modelo, política de billing/overage, grant PRODUCER e armazenamento privado. Batch, Flex e Priority permanecem bloqueados. A saída WAV é privada, ligada ao asset de origem e não é publicada nem enviada automaticamente.
