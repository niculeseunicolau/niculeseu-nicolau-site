# WhatsApp Cloud API — entrada controlada

## Objectivo

Receber mensagens de clientes através da WhatsApp Cloud API, associá-las a um espaço de cliente e encaminhá-las para a fila interna do agente `SUPPORT`. A integração é **inbound-only**: não envia mensagens, não responde automaticamente e não confirma marcações ou compromissos.

## Configuração necessária

1. Criar/configurar a aplicação Meta e activar o produto WhatsApp.
2. Configurar no Worker os secrets `WHATSAPP_APP_SECRET` e `WHATSAPP_VERIFY_TOKEN`. Não colocar estes valores em D1, HTML, ficheiros versionados ou logs.
3. Na área **Atendimento e marcações**, seleccionar o espaço de cliente activo e guardar o respectivo `Phone Number ID`.
4. Na Meta, configurar o callback para o domínio público real do Worker, acrescentando `/api/webhooks/whatsapp`, e usar o mesmo verify token configurado no Worker.
5. Subscrever o evento `messages`.
6. Enviar uma mensagem real de teste. O canal só passa de `testing` para `active` depois de uma mensagem com assinatura válida ser recebida e encaminhada com sucesso para revisão humana.

O domínio público do Worker deve ser obtido na configuração Cloudflare do projecto; não se deve presumir um domínio `workers.dev` nem inventar uma URL.

## Segurança e comportamento

- GET de verificação exige `hub.mode=subscribe` e comparação do `hub.verify_token`.
- POST exige `X-Hub-Signature-256` HMAC-SHA256 calculado sobre o corpo bruto, com `WHATSAPP_APP_SECRET`.
- O corpo é lido em streaming e limitado a 1 MiB; a leitura é cancelada quando o limite é ultrapassado. O parser limita cada lote a 100 mensagens e cada mensagem a 4.000 caracteres. Quando o texto excede o limite, a tarefa de revisão humana identifica explicitamente que o conteúdo foi truncado.
- `provider_message_id` e o índice único por espaço/número de origem protegem contra duplicação. A recepção permanece bloqueada até a migration 0044 estar registada.
- Mensagens novas criam/actualizam uma conversa com retenção de 30 dias e uma tarefa `SUPPORT` idempotente.
- Mensagens com indicadores clínicos urgentes são escaladas para revisão prioritária, sem diagnóstico.
- Uma mensagem recebida inicia a conversa com consentimento `unknown`; não equivale a adesão geral a marketing. A IA Mãe e SUPPORT podem ler internamente essa conversa para tratar o pedido iniciado pelo cliente, mas nenhum agente ganha permissão de marketing ou envio. `PARAR`, `SAIR`, `STOP`, `UNSUBSCRIBE` e equivalentes suportados retiram o consentimento, fecham a conversa e impedem novo encaminhamento.
- Eventos de estado de entrega não são tratados como mensagens de cliente.
- Tipos multimédia são registados como marcador de tipo; o download de imagem, áudio e vídeo não está implementado neste adaptador.
- Não existe chamada à Graph API para envio. `outbound_enabled` permanece `false`.

## Estado operacional

A presença dos dois Worker Secrets significa apenas que a verificação pode começar. O estado do canal permanece `testing` até ser processada uma mensagem assinada. O Command Center distingue credenciais, mapeamento e recepção efectivamente verificada.

## Rollback

Para suspender a recepção, alterar o canal WhatsApp do espaço para `disabled` na D1 através do procedimento administrativo aprovado, ou retirar os Worker Secrets. Não apagar conversas nem mensagens para fazer rollback. A migração 0044 cria apenas um índice único parcial e um registo no ledger; não elimina dados.
