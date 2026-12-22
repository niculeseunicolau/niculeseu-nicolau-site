# Fase 44 — WhatsApp Cloud API inbound

**Implementação local:** código e testes adicionados; ainda não validado por execução final.

## Entregáveis

- Verificação GET do webhook Meta.
- Leitura limitada do corpo em streaming (1 MiB), cancelando a leitura quando excede o limite.
- Verificação HMAC-SHA256 de todos os POSTs antes de interpretar o payload.
- Parser limitado a mensagens de entrada, ignorando callbacks de estado.
- Mapeamento Founder-only do Phone Number ID ao espaço de cliente.
- Idempotência por ID de mensagem e thread por espaço.
- Encaminhamento para `SUPPORT` com revisão humana obrigatória.
- Escalação prioritária de sinais clínicos urgentes, sem diagnóstico.
- Estado de consentimento começa como `unknown`; uma mensagem recebida não é convertida em consentimento geral de marketing. Revogação por comandos de saída (`PARAR`, `SAIR`, `STOP`, `UNSUBSCRIBE`).
- Command Center e Integrações distinguem secrets, canais mapeados e canais verificados.
- Envio automático desactivado; nenhum token de acesso de envio é necessário.

## Critérios de aceitação final

1. Migração 0044 aplicada apenas após backup, validação de duplicados e aprovação de produção.
2. GET Meta devolve exactamente o challenge quando o verify token é válido e recusa tokens inválidos.
3. POST assinado só é processado quando a migration 0044 está registada; caso contrário devolve 503 sem persistir mensagens.
4. POST sem assinatura válida recebe 401; payload acima de 1 MiB recebe 413.
5. Mensagem válida cria exactamente uma mensagem e uma tarefa de revisão humana.
6. Reentrega do mesmo webhook não duplica a mensagem nem a tarefa.
7. Canal só fica `active` depois de um evento assinado e fila de revisão bem-sucedidos.
8. Opt-out fecha a conversa e impede tarefas subsequentes.
9. Nenhuma chamada de envio, resposta automática ou confirmação de marcação ocorre.
10. O Command Center não declara o canal operacional antes da verificação real.
11. Testes Node/Python, sintaxe Worker, diff e validação de UI passam no gate final.

## Dependências externas ainda necessárias

- Meta Business App com WhatsApp Cloud API configurada.
- `WHATSAPP_APP_SECRET` e `WHATSAPP_VERIFY_TOKEN` adicionados como Worker Secrets pelo Fundador.
- Phone Number ID associado ao espaço de cliente.
- Callback configurado na Meta e primeira mensagem assinada recebida.
- Migração 0044 aplicada em produção apenas na janela de publicação aprovada.

Não declarar esta integração operacional antes de todas as dependências externas e critérios acima estarem comprovados.
