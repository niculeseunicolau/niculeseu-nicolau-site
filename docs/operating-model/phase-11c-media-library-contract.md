# Contrato funcional — Biblioteca multimédia Pechoty

**Estado do código:** integrado em PRs #54, #55, #56 e #57; a extensão de remoção auditada está em validação neste pacote.  
**Estado de produção:** bloqueado pela ausência da migration 0025 e pela desactivação de R2 na conta Cloudflare.  
**Proprietário do módulo:** Fundador / equipa de engenharia.  
**Fonte de verdade:** D1 para metadados e propriedade; R2 privado para bytes do objecto.

## 1. Objectivo e âmbito

Permitir ao Fundador guardar, consultar, pré-visualizar, transferir e remover imagens e ficheiros de áudio privados. O módulo não publica conteúdo, não gera imagens, não transcreve áudio e não dá acesso público aos objectos.

## 2. Autorização

- Todas as rotas exigem sessão administrativa autenticada.
- Papel exigido: founder.
- Permissão server-side: media.manage.
- O identificador do proprietário vem da sessão validada; nunca do corpo, query string ou cabeçalho enviado pelo browser.
- Sessão sem actor_id explícito é recusada.
- Operador, auditor e clientes não acedem a este módulo.
- A interface esconde a navegação para papéis não Founder, mas a API continua a aplicar a autorização independentemente da UI.

## 3. Contratos HTTP

### POST /api/admin/media-assets

**Objectivo:** criar ou reutilizar um ficheiro privado.

Headers:
- Content-Type: MIME permitido.
- X-Media-Kind: image ou audio.
- X-Request-Id: chave de idempotência entre 8 e 120 caracteres, alfanumérica ou com . _ : -.

Body: bytes binários crus, sem multipart e sem JSON.

MIME/tamanho:
- Imagem: image/png, image/jpeg ou image/webp; máximo 10 MiB.
- Áudio: audio/wav, audio/mpeg, audio/mp4, audio/ogg ou audio/webm; máximo 25 MiB.

Validação:
- Limite de leitura do stream, sem confiar apenas em Content-Length.
- Assinatura binária compatível com o MIME declarado.
- SHA-256 calculado no servidor.
- Proprietário obtido da sessão.
- Object key não controlada pelo cliente.
- Metadados privados/no-store.
- Auditoria obrigatória antes de devolver sucesso. Se a auditoria falhar após a gravação, o activo passa para quarantined; o objecto e os metadados ficam identificados para remoção/reconciliação, nunca para reutilização como upload concluído. Um retry idempotente só reutiliza activos stored com evento de auditoria persistido.

Respostas:
- 201: objecto e metadados persistidos, auditoria registada.
- 200: retry idempotente com o mesmo conteúdo e proprietário.
- 403: papel/permissão/identidade não autorizados.
- 409: mesma chave usada com conteúdo diferente.
- 413: tamanho excedido.
- 415: MIME ou assinatura inválida.
- 422: outro erro de validação.
- 503: storage, persistência ou auditoria indisponível.

### GET /api/admin/media-assets

**Objectivo:** listar até 100 metadados do proprietário autenticado e devolver storage_ready, calculado pela presença dos métodos R2 put/get/delete. Não devolve object keys, URLs públicas ou dados de outros proprietários. A UI mantém upload, preview e remoção desactivados até storage_ready ser true; erro de autorização/configuração mantém o módulo bloqueado.

### GET /api/admin/media-assets/:id

**Objectivo:** consultar metadados de um activo do proprietário autenticado. Outro proprietário recebe 404 para não revelar a existência do activo.

### GET /api/admin/media-assets/:id/content

**Objectivo:** transmitir o conteúdo privado depois de verificar proprietário e estado stored.

Headers de resposta:
- Content-Type obtido dos metadados validados.
- Cache-Control: private, no-store.
- Content-Disposition: inline.
- X-Content-Type-Options: nosniff.
- Cross-Origin-Resource-Policy: same-origin.

A leitura é auditada antes de devolver bytes. O evento de upload bem-sucedido também tem de existir; um activo sem esse evento não pode ser transmitido. Falha de lookup ou auditoria bloqueia o conteúdo.

### DELETE /api/admin/media-assets/:id

**Objectivo:** remover o objecto e manter registo auditável da remoção.

Fluxo:
1. Confirmar proprietário e estado.
2. Registar media.asset_delete_requested.
3. Mudar stored para quarantined antes de apagar o objecto.
4. Apagar o objecto R2.
5. Mudar quarantined para deleted.
6. Registar media.asset_deleted.
7. Devolver sucesso apenas depois da persistência e auditoria final.

Recuperação:
- Se o pedido de auditoria falhar, não apagar.
- Se a mudança para quarantined falhar, não apagar.
- Se a remoção R2 ou a actualização D1 falhar, manter quarantined e devolver erro de recuperação; repetir DELETE retoma a operação.
- Se o objecto e o estado deleted estiverem persistidos mas a auditoria final falhar, o retry regista media.asset_delete_reconciled e confirma o estado.
- Outro proprietário recebe 404.
- Activo já deleted é idempotente e não é apagado novamente.

## 4. Modelo de dados e armazenamento

A migration 0025 cria media_assets com:
- id, owner_id, kind, object_key, content_type, size_bytes, sha256, idempotency_key, status e created_at.
- status permitido: stored, quarantined ou deleted.
- unicidade por owner_id + idempotency_key e por object_key.
- índices por proprietário/data e estado/data.
- permissão Founder media.manage.

R2 é privado. A aplicação não deve expor bucket público, custom domain público ou presigned URL permanente.

## 5. Interface

- Página Biblioteca multimédia exclusiva do Founder.
- Upload com limites e formatos indicados; validação de browser é apenas conveniência, não substitui a validação do Worker.
- Imagens têm preview privado; áudio usa controlos nativos de reprodução; ficheiros activos podem ser transferidos.
- Remoção exige confirmação explícita; estado quarantined permite repetir a remoção.
- Estados de vazio, carregamento, sucesso, erro e configuração ausente devem ser claros.
- Erro de configuração nunca pode ser apresentado como upload concluído.
- O estado de remoção deve distinguir disponível, a remover e removido.

## 6. Testes obrigatórios

- Sem sessão, papel errado, permission missing e actor_id ausente.
- MIME inválido, assinatura falsa, ficheiro vazio e tamanho acima do limite.
- Content-Length ausente/falso e stream acima do limite.
- R2 ausente, erro no put, erro na leitura, erro na remoção.
- D1 insert/update/delete falha.
- Auditoria falha antes e depois da mutação.
- Retry idempotente igual e conflito com conteúdo diferente.
- Concorrência em upload e remoção.
- Proprietário A não lista, lê, descarrega ou remove activos de B.
- Cache privada e nosniff no conteúdo.
- UI: carregamento, vazio, upload, retry após timeout, preview de imagem, áudio, download, confirmação de remoção, estado quarantined e remoção concluída.

## 7. Dependências e estado actual verificado

- O código da migration 0025 existe em migrations/0025_owned_media_assets.sql.
- Consulta read-only à D1 de produção confirmou ausência da tabela media_assets e do registo 0025.
- A API de listagem de buckets R2 devolveu 403 e indicou que R2 deve ser activado no Dashboard.
- R2 inclui franquia gratuita mensal, mas cobra acima da franquia. As spending limits documentadas pela Cloudflare não abrangem R2; por isso não existe prova de que o uso possa ser limitado a 0 USD no nível da conta.
- Não activar R2 nem aplicar migration 0025 enquanto não existir controlo de custos compatível com o orçamento 0 USD e autorização específica do Fundador.
- A publicação de Pages não activa este backend. O Worker de produção não foi actualizado por esta alteração.
- Não foi feito upload real de ficheiros.

## 8. Critério de fecho

O módulo só pode ser declarado operacional quando:
- migration 0025 aplicada uma única vez, com backup/export e validação de restore;
- bucket R2 privado criado e binding MEDIA_BUCKET ligado ao Worker de produção;
- custo e overage controlados de forma compatível com 0 USD;
- deploy do Worker concluído e versão activa confirmada;
- testes autenticados reais de upload, listagem, preview, download, remoção e isolamento de proprietário passam;
- logs/auditoria e recuperação de falhas parciais verificados;
- validação com utilizadores concluída e documentada.

Até lá, o estado é BLOQUEADO PARA PRODUÇÃO, não CONCLUÍDO.
