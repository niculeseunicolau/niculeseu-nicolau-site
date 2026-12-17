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
3. Quando R2 estiver activado e o binding privado existir, o objecto será guardado em R2. Actualmente esta etapa permanece bloqueada; não há upload de produção.
4. PRODUCER recebe uma tarefa com acesso limitado ao asset e usa media.inspect com GLM-4.6V-Flash para imagem, vídeo, PDF ou texto.
5. Após a análise, são encaminhadas tarefas dependentes para CREATOR, PRODUCER, MARKETING e COMMUNITY, com rascunhos separados para TikTok, YouTube, Instagram, Facebook e WhatsApp.
6. O Fundador edita, aprova ou rejeita cada rascunho. Aprovação interna não publica nem envia conteúdo.

## Segurança e recuperação
- Todas as rotas exigem papel Founder e media.manage.
- Os objectos não têm URL público permanente. PDF/vídeo usam URL R2 pré-assinado, de curta duração, apenas para a chamada do modelo.
- Upload multipart é idempotente por X-Request-Id; partes são confirmadas antes de concluir o objecto.
- Falha de auditoria coloca o asset em quarentena. Falha na remoção pode ser repetida sem declarar sucesso falso.
- A ferramenta media.inspect só permite ao agente PRODUCER ler assets ligados à própria tarefa.
- A análise trata o conteúdo recebido como dados não confiáveis; não executa instruções nele contidas.

## Configuração externa ainda necessária
- Activar R2 no Dashboard Cloudflare e criar um bucket privado. A API devolveu o código 10042, indicando que R2 ainda não está activo.
- Ligar MEDIA_BUCKET ao Worker.
- Criar credenciais S3 limitadas ao bucket para URLs assinados de leitura e guardar R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME e CF_ACCOUNT_ID como variáveis/secrets do Worker.
- Aplicar a migration 0026 apenas depois de export/backup e validação de recuperação.
- Confirmar a quota de GLM-4.6V-Flash no painel Z.AI; o código mantém o gate de utilização explícito.

## Limites conhecidos
- Áudio é recebido e guardado, mas não é apresentado como analisado até haver transcrição real. O endpoint Groq Whisper publica preço de $0,04 por hora no modelo turbo; não foi ligado.
- O adaptador de imagem GLM exige JPEG/PNG até 5 MB e 6000 × 6000; o browser cria derivados para os formatos de imagem suportados pelo navegador.
- Não existe publicação automática para qualquer rede social. O fluxo termina em rascunho e aprovação humana.
