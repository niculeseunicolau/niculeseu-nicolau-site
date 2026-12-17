# Fase 23 — Centro de Comando, ingestão multimédia e limpeza de artefactos

## Centro de Comando unificado
- Mantém um único Centro de Comando e um único painel de prioridades; não duplica a página nem cria um segundo dashboard.
- Apresenta indicadores consultados pela API: agentes, leads, fila, falhas, validações pendentes e conversas abertas.
- As prioridades abrem as áreas existentes. O painel não cria tarefas, não altera dependências e não publica.
- O plano da IA Mãe é opcional e iniciado pelo Fundador. Só chama a rota STANDARD quando Z.AI está configurado e elegível, com `provider: zai` e fallback desactivado; a interface rejeita respostas que não identifiquem o fornecedor Z.AI.
- O plano é texto consultivo, não executa as recomendações.

## Política de modelos e custos Z.AI
- Texto STANDARD: `glm-4.7-flash`; texto ADVANCED: `glm-4.5-flash`; visão: `glm-4.6v-flash`.
- A tabela oficial apresenta estes três modelos com entrada, entrada em cache, armazenamento de cache e saída a custo zero.
- A documentação pública não apresenta valores numéricos de RPM/TPM ou concorrência para estes modelos; os limites devem ser confirmados na página de rate limits autenticada da conta.
- GLM-ASR, pesquisa web integrada, geração de imagem e geração de vídeo têm tarifários próprios e não são chamados por este fluxo.
- A chamada de texto do plano de comando usa Z.AI explicitamente e fallback desactivado; a análise multimédia usa apenas GLM-4.6V-Flash.

## Ingestão multimédia
- O original é preservado. O browser cria um derivado JPEG quando o formato, tamanho ou dimensões não são aceites pelo modelo de visão.
- O Worker verifica novamente as dimensões a partir dos bytes armazenados; metadados do browser não substituem essa verificação.
- O estado `stored_only` indica que o original foi guardado, mas não pôde ser analisado; `queued` indica que a análise entrou na fila. A razão permanece em `metadata_json`.
- PDF, DOCX, XLSX, PPTX e JSONL usam `file_url`; vídeo usa `video_url` com URL assinada; imagem usa JPEG/PNG Base64 dentro dos limites publicados.
- Áudio é armazenado sem accionar transcrição paga. A análise de áudio permanece bloqueada até existir um serviço ASR gratuito confirmado.
- Os rascunhos por TikTok, YouTube, Instagram, Facebook/Meta e WhatsApp continuam separados e sujeitos a edição e aprovação humana.

## Limpeza de documentos gerados
- O Fundador pode apagar apenas o artefacto Markdown seleccionado.
- Cada remoção é registada no log de segurança antes e depois da operação.
- A tarefa, o task run, as verificações e o histórico do agente não são apagados.
- A interface pede confirmação individual; não executa limpeza em massa nem apaga documentos automaticamente.

## Preservação e custos
- Não altera o roster fixo de 12 agentes.
- Não cria novas migrações nem escreve na D1 de produção.
- Não activa R2, não cria binding MEDIA_BUCKET, não chama modelos durante testes e não publica nem envia mensagens.
- A allowlist do runtime mantém apenas os IDs gratuitos explicitamente aprovados para texto e visão; não aceita modelos externos fora dessa lista.
- A migration 0026 está aplicada e a estrutura da biblioteca está pronta. O armazenamento continua bloqueado até existir o binding privado `MEDIA_BUCKET`; R2 permanece desactivado para respeitar o orçamento de 0 USD.

## Validação
- Testes Python cobrem a navegação, o Centro de Comando, os estados multimédia e a limpeza de artefactos.
- Testes Node cobrem limites de imagem, PDF, vídeo, áudio e política de retry HTTP.
- CI deve passar antes de integrar a fase.
