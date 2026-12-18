# Fase 17 — Biblioteca multimédia e fluxo editorial

## Objectivo
Unificar a entrada privada de ficheiros, a análise por agentes e a preparação de rascunhos próprios por plataforma, sem publicação automática.

## Formatos e limites implementados no código
- Imagens: JPEG, PNG, WebP, GIF e AVIF; até 50 MB. Para GLM-4.6V, o navegador cria um derivado JPEG/PNG até 5 MB quando necessário.
- Áudio: MP3, WAV, M4A/MP4, AAC, OGG, WebM e FLAC; até 250 MB. O armazenamento está previsto, mas a transcrição automática permanece bloqueada enquanto não existir um fornecedor ASR gratuito confirmado. Groq Whisper tem preço publicado por hora, pelo que não é activado sob a política de custo zero.
- Vídeo: MP4, MOV e Matroska; limite de ingestão 200 MB. O adaptador GLM-4.6V aceita MP4/MOV/MKV através de URL temporário assinado.
- Documentos: PDF, DOCX, XLSX e PPTX até 100 MB; TXT/Markdown/CSV até 1 MB; JSONL validado como texto estruturado.
- Upload em partes de 10 MB para evitar enviar ficheiros grandes num único pedido.

## Fluxo de produção
1. O Fundador carrega o ficheiro.
2. O Worker valida MIME, assinatura, tamanho, identidade, propriedade e idempotência.
3. Quando as credenciais Backblaze B2 estiverem configuradas, o objecto será guardado no bucket privado `pechoty2`. O adaptador usa o endpoint S3 `https://s3.eu-central-003.backblazeb2.com`, região `eu-central-003`, Signature V4 e multipart.
4. PRODUCER recebe uma tarefa com acesso limitado ao asset e usa media.inspect com GLM-4.6V-Flash para imagem, vídeo, PDF ou texto.
5. Após a análise, são encaminhadas tarefas dependentes para CREATOR, PRODUCER, MARKETING e COMMUNITY, com rascunhos separados para TikTok, YouTube, Instagram, Facebook e WhatsApp.
6. O Fundador edita, aprova ou rejeita cada rascunho. Aprovação interna não publica nem envia conteúdo.

## Segurança e recuperação
- Todas as rotas exigem papel Founder e media.manage.
- Os objectos não têm URL público permanente. PDF/vídeo usam URLs S3 pré-assinados, de curta duração, apenas para a chamada do modelo.
- Upload multipart é idempotente por X-Request-Id; partes são confirmadas antes de concluir o objecto.
- Falha de auditoria coloca o asset em quarentena. Falha na remoção pode ser repetida sem declarar sucesso falso.
- A ferramenta media.inspect só permite ao agente PRODUCER ler assets ligados à própria tarefa.
- A análise trata o conteúdo recebido como dados não confiáveis; não executa instruções nele contidas.

## Configuração externa ainda necessária
- Usar o bucket privado `pechoty2`, na região `eu-central-003`, endpoint `https://s3.eu-central-003.backblazeb2.com`.
- Em **Application Keys**, criar uma chave dedicada ao bucket `pechoty2`, com permissões `readFiles`, `writeFiles`, `deleteFiles` e `listAllBucketNames`. Guardar o Key ID e a Application Key no momento da criação; o segredo só é apresentado uma vez.
- Configurar `B2_S3_ENDPOINT`, `B2_REGION` e `B2_BUCKET_NAME` como variáveis do Worker; guardar `B2_KEY_ID` e `B2_APPLICATION_KEY` como Secrets. A autenticação usa Signature V4 e HTTPS.
- O código limita o armazenamento acompanhado a 8 GiB. Esta é uma guarda da aplicação, não uma garantia de ausência de custos: confirmar também armazenamento, downloads, transacções e condições da conta Backblaze.
- A migration `0029_tigris_storage_usage` permanece preservada por histórico, mas o adaptador Backblaze não a consulta.
- Confirmar a quota de GLM-4.6V-Flash no painel Z.AI; o código mantém o gate de utilização explícito.

## Limites conhecidos
- Áudio é recebido e guardado, mas não é apresentado como analisado até haver transcrição real. O endpoint Groq Whisper publica preço de $0,04 por hora no modelo turbo; não foi ligado.
- O adaptador de imagem GLM exige JPEG/PNG até 5 MB e 6000 × 6000; o browser cria derivados para os formatos de imagem suportados pelo navegador.
- Não existe publicação automática para qualquer rede social. O fluxo termina em rascunho e aprovação humana.


## Diagnóstico Backblaze B2 independente do R2

O teste de integração do B2 instancia directamente o adaptador S3 do Backblaze, mesmo quando a binding R2 `MEDIA_BUCKET` continua como armazenamento primário. O diagnóstico cria dois objectos temporários com nomes aleatórios no prefixo derivado de um registo de media existente, valida PutObject/HeadObject/GetObject/DeleteObject e o fluxo multipart, e tenta remover ambos os objectos e abortar sessões incompletas em caso de falha. O armazenamento primário não é alterado e nenhum ficheiro de utilizador é substituído.

A Application Key do B2 precisa de permissões de leitura, escrita e remoção no bucket/prefixo. O diagnóstico só pode ser executado por uma sessão administrativa autorizada; se não existir um registo de media para determinar o prefixo, a API devolve `B2_TEST_ASSET_REQUIRED` sem criar objectos.
