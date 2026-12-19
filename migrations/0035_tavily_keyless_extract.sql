-- Phase 35: Tavily keyless Search/Extract with explicitly gated free-key fallback.
-- Search and Extract remain usable without a key; account-key fallback requires
-- both account-level free-quota confirmation and paid-overage disablement.
UPDATE agent_tool_catalog
SET description='Pesquisar na web através do Tavily keyless gratuito; usar chave de conta apenas com quota gratuita e bloqueio de cobrança confirmados.',
    updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tool_key='web.search';

INSERT OR IGNORE INTO agent_tool_catalog
 (tool_key,category,description,input_schema_json,risk_level,requires_human_approval,enabled)
VALUES
 ('web.extract','research','Extrair conteúdo Markdown de URLs públicas com Tavily; devolve resultados e falhas por URL, sem executar acções nos sites.',
  '{"type":"object","properties":{"urls":{"type":"array","items":{"type":"string","format":"uri"},"minItems":1,"maxItems":5},"query":{"type":"string","maxLength":500}},"required":["urls"],"additionalProperties":false}',
  'low',0,1);

INSERT OR IGNORE INTO agent_tool_permissions
 (agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'web.extract','allow',1,'{"max_urls":5,"public_http_https_only":true}','founder'
FROM agents WHERE status='active' AND code IN ('FOUNDER_ADVISOR','SCOUT','RESEARCH','OPERATIONS');

INSERT OR IGNORE INTO agent_tool_catalog
 (tool_key,category,description,input_schema_json,risk_level,requires_human_approval,enabled)
VALUES
 ('tavily.docs.search','research','Pesquisar docs.tavily.com pelo índice .well-known/search, devolvendo Markdown. Não é a API de pesquisa web.',
  '{"type":"object","properties":{"query":{"type":"string","minLength":4,"maxLength":400}},"required":["query"],"additionalProperties":false}',
  'low',0,1);

INSERT OR IGNORE INTO agent_tool_permissions
 (agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'tavily.docs.search','allow',1,'{"documentation_domain":"docs.tavily.com"}','founder'
FROM agents WHERE status='active' AND code IN ('SCOUT','RESEARCH');

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0035_tavily_keyless_extract',NULL,
 'Enables Tavily keyless Search and Extract for research agents; account-key fallback is gated by explicit free-quota and paid-overage protections.');
