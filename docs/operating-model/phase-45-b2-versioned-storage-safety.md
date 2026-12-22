# Fase 45 — Backblaze B2: inventário versionado e salvaguarda de escrita

**Estado local:** implementada e validada em testes com mocks e SQLite.  
**Estado de produção:** não aplicada; não certificada; uploads permanecem bloqueados.  
**Âmbito:** Backblaze B2 privado, bucket pechoty2, região eu-central-003.

## Problema

A contagem de activos em D1 não representa necessariamente o consumo do bucket. Objectos sem registo e versões anteriores retidas continuam a ocupar armazenamento. Um DELETE pelo nome cria um marcador de eliminação e não apaga as versões anteriores.

## Política de custo

- A franquia de armazenamento do B2 cobre os primeiros 10 GB da conta; o armazenamento acima desse limite é cobrado mensalmente.
- ListObjectVersions é Class C; HeadObject e GetObject são Class B. A tabela de transacções oficial da Backblaze classifica A/B/C como gratuitas no modelo pay-as-you-go.
- A salvaguarda interna usa 8 GiB como limite conservador para o conjunto de todos os buckets da conta.
- B2_STORAGE_USAGE_VERIFIED permanece false por defeito. B2_OTHER_BUCKETS_BYTES=0 não é prova de inventário e não activa a escrita.
- Não se lê nem altera billing, caps, secrets ou configurações da conta Backblaze a partir do Worker.

Fontes oficiais consultadas em 21-12-2026:
- https://www.backblaze.com/cloud-storage/transaction-pricing
- https://www.backblaze.com/cloud-storage/pricing
- https://www.backblaze.com/docs/cloud-storage-data-caps-and-alerts

## Implementação

1. ListObjectVersions percorre todas as páginas, somando versões de objectos e marcadores de eliminação.
2. A auditoria read-only valida HeadObject e lê um byte de um activo D1 existente.
3. A capacidade é reconciliada com activos persistidos e reservas multipart pendentes.
4. A atestação do Fundador inclui bytes usados por todos os outros buckets.
5. Um lease global, único e expirável em D1 serializa a auditoria de capacidade e a reserva inicial de escrita.
6. Upload multipart mantém a reserva em D1 durante a transferência; a escrita directa e a síntese TTS mantêm o lease até persistirem o activo.
7. Se a migration, tabela, lease, inventário ou atestação falhar, a escrita falha fechada.
8. Um resultado read_only nunca é apresentado como teste de escrita/remoção.

## Migração

- Ficheiro: migrations/0045_b2_storage_write_lock.sql
- Operação: cria b2_storage_write_locks e índice de expiração; regista 0045 no ledger.
- Dados existentes: não altera nem elimina activos, versões, conversas ou tarefas.
- Estado: apenas working tree. Não aplicar em produção sem backup recuperável, ensaio isolado e aprovação específica do Fundador.

## Critérios de aceitação

- [x] Paginação de ListObjectVersions e contagem de versões/marcadores.
- [x] Falha fechada quando inventário ou atestação não está disponível.
- [x] Valor vazio em B2_OTHER_BUCKETS_BYTES não é interpretado como zero.
- [x] Lease D1 exclusivo, expirável e libertado por token.
- [x] Upload multipart, activo directo e TTS usam o lease.
- [x] O diagnóstico read-only não executa PUT, DELETE nem multipart.
- [x] Health e Command Center exigem migration/tabela 0045.
- [x] Testes Node e SQLite para os caminhos locais.
- [ ] Migration 0045 aplicada em produção após autorização.
- [ ] Inventário real do bucket e restantes buckets validado pelo Fundador.
- [ ] Primeira leitura real B2 bem-sucedida, sem escrita nem remoção.
- [ ] Aprovação específica de custo/overage e limites de conta antes de qualquer escrita.
- [ ] Upload real e reconciliação D1/B2 aprovados numa janela controlada.

## Rollback

- Antes da migration: manter B2_STORAGE_USAGE_VERIFIED=false; nenhuma escrita é permitida.
- Depois da migration: suspender escritas mantendo a flag false; não remover a tabela nem apagar dados.
- Se um lease ficar preso, aguardar a expiração; só o Fundador pode autorizar limpeza manual depois de confirmar que não existe operação em curso.
- Nunca usar DELETE de objectos para tentar libertar espaço sem conhecer a política de versionamento e retenção.


### Limpeza de multipart expirada

A rotina automática de abortar multipart expirado também é uma mutação externa. Em produção, `MEDIA_MULTIPART_CLEANUP_ENABLED` fica deliberadamente ausente (o Worker exige o valor explícito `true`); para B2, `B2_MULTIPART_CLEANUP_ENABLED=false`. A rotina só pode executar após aprovação explícita, atestação do uso total da conta e aquisição do lease D1 global. O mesmo bloqueio por defeito aplica-se ao R2. Sem qualquer destes pré-requisitos, a rotina devolve um estado de bloqueio e não chama o B2.
