-- Phase 7B: establish a reviewable, source-backed company knowledge baseline.
-- The record is deliberately DRAFT. It must not enter agent context until Founder approval.
-- Idempotent by stable record ID; does not alter existing knowledge or operational memory.
INSERT OR IGNORE INTO knowledge_items
 (id,title,content,department,source_type,source_id,access_level,knowledge_type,status,
  source_reference,valid_from,valid_until,version,tags_json,content_hash,created_by)
VALUES
 ('5530ff59-7d7f-4d0a-b120-f89810295d76',
  'Perfil empresarial inicial — Pechoty Entertainment',
  'IDENTIDADE E ÂMBITO
Nome operacional documentado: Pechoty Entertainment.
Natureza documentada: espaço de trabalho empresarial digital, liderado pelo fundador, orientado à prestação de serviços de IA a empresas, profissionais independentes e indivíduos.

DIRECÇÃO DE PRODUTO DOCUMENTADA
- Pesquisa de marketing e produção de conteúdos assistidas por IA.
- Apoio de IA às vendas e qualificação de potenciais clientes.
- CRM e acompanhamento de clientes.
- Operações internas e coordenação de tarefas.
- Escritório de IA controlado pelo fundador, coordenado pela IA Mãe.

GOVERNAÇÃO DOCUMENTADA
O fundador conserva a autoridade de aprovação para publicação pública, pagamentos, contratos, contacto em massa e outras acções sensíveis.
A aprovação humana é uma condição de controlo; não significa que a aprovação, por si só, execute uma acção externa.

LIMITES DESTE REGISTO
Este conteúdo foi extraído do README.md do repositório Pechoty na revisão usada para preparar a migração. É um ponto de partida para revisão do fundador, não uma confirmação de registo legal, preços, catálogo comercial final, clientes, receitas, equipa contratada, SLA, cobertura geográfica ou integrações funcionais.
Não inventar nem assumir esses dados. Cada serviço, preço, política, compromisso ou capacidade deve ser documentado e aprovado separadamente antes de ser usado comercialmente.',
  'Direcção','repository',NULL,'company','company_profile','draft',
  'https://github.com/niculeseunicolau/niculeseu-nicolau-site/blob/main/README.md',
  NULL,NULL,1,
  '["company-profile","founder-review","source-backed","phase-7b"]',
  '230f59353740e4e1a8572c8c4d5db185c8a6cf17618bba2f0087907d842b1f32',
  'system');
INSERT OR IGNORE INTO knowledge_item_versions
 (id,knowledge_item_id,version,title,content,metadata_json,created_by,change_note)
SELECT
 '8e2a7a6d-32e4-4c51-8e65-6b61c30dbd2e',
 id,version,title,content,
 '{"knowledge_type":"company_profile","department":"Direcção","access_level":"company","source_reference":"https://github.com/niculeseunicolau/niculeseu-nicolau-site/blob/main/README.md","tags":["company-profile","founder-review","source-backed","phase-7b"]}',
 'system','Snapshot inicial de conhecimento empresarial; criado como rascunho para revisão do Fundador.'
FROM knowledge_items
WHERE id='5530ff59-7d7f-4d0a-b120-f89810295d76' AND version=1;
INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0013_founder_reviewable_company_knowledge',NULL,
 'Seeds a source-backed Pechoty company profile as DRAFT for Founder review; no automatic approval or external side effects.');
