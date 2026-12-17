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
3. Quando o binding privado Tigris estiver configurado, o objecto será guardado no bucket dedicado. O adaptador usa endpoint S3, região `auto`, virtual-hosted addressing, Signature V4 e multipart; a activação aguarda as credenciais do Fundador.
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
- Criar um bucket privado dedicado no Tigris, na classe Standard, e uma access key limitada ao bucket.
- Configurar `TIGRIS_BUCKET_NAME` como variável e `TIGRIS_ACCESS_KEY_ID` / `TIGRIS_SECRET_ACCESS_KEY` como Secrets no Worker `niculeseu-company-api`; endpoint `https://t3.storage.dev` e região `auto`. O Access Key ID deve ter exactamente 32 caracteres e começar por `tid_`; a Secret Access Key deve começar por `tsec_`. A validação rejeita chaves truncadas antes de enviar qualquer pedido.
- A migration `0029_tigris_storage_usage` foi testada no preview e aplicada em produção. O código bloqueia novos pedidos antes de ultrapassar 4 GiB, 8.000 pedidos Class A ou 80.000 Class B por mês.
- A quota gratuita publicada pela Tigris é 5 GB, 10.000 pedidos Class A e 100.000 Class B por mês; pedidos e armazenamento acima dos limites podem ser cobrados. A guarda da aplicação mantém margem, mas não contabiliza tráfego externo feito fora deste Worker.
- Confirmar a quota de GLM-4.6V-Flash no painel Z.AI; o código mantém o gate de utilização explícito.

## Limites conhecidos
- Áudio é recebido e guardado, mas não é apresentado como analisado até haver transcrição real. O endpoint Groq Whisper publica preço de $0,04 por hora no modelo turbo; não foi ligado.
- O adaptador de imagem GLM exige JPEG/PNG até 5 MB e 6000 × 6000; o browser cria derivados para os formatos de imagem suportados pelo navegador.
- Não existe publicação automática para qualquer rede social. O fluxo termina em rascunho e aprovação humana.
