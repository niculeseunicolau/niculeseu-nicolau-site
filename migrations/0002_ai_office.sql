-- Pechoty AI Office: additive migration; preserves existing leads table.
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  department TEXT NOT NULL,
  purpose TEXT NOT NULL,
  brain TEXT NOT NULL CHECK (brain IN ('mother','third','fourth')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  agent_id TEXT REFERENCES agents(id),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','completed','failed','cancelled')),
  result TEXT,
  created_by TEXT NOT NULL DEFAULT 'founder',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_tasks_status_created ON tasks(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_agent_status ON tasks(agent_id, status);
CREATE TABLE IF NOT EXISTS ai_conversations (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT 'Conversa com a IA Mãe',
  channel TEXT NOT NULL DEFAULT 'internal' CHECK (channel IN ('internal','whatsapp')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS ai_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','model','system')),
  content TEXT NOT NULL,
  model TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation ON ai_messages(conversation_id, created_at);
CREATE TABLE IF NOT EXISTS automation_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received','processed','failed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_automation_events_status ON automation_events(status, created_at DESC);
INSERT OR IGNORE INTO agents (id,code,name,department,purpose,brain) VALUES
('agent-mother','MOTHER','IA Mãe','Direcção e Orquestração','Recebe orientações do fundador, coordena agentes, organiza prioridades e supervisiona a execução.','mother'),
('agent-scout','SCOUT','Agente de Pesquisa','Marketing e Inteligência','Pesquisa referências, tendências, concorrência e oportunidades; entrega fontes e sínteses verificáveis.','third'),
('agent-creator','CREATOR','Agente de Criação','Marketing e Conteúdo','Transforma briefings e referências aprovadas em propostas de conteúdo e campanhas.','fourth'),
('agent-sales','SALES','Agente Comercial','Vendas','Prepara respostas comerciais, qualifica oportunidades e recomenda próximos passos.','fourth'),
('agent-support','SUPPORT','Agente de Atendimento','Atendimento ao Cliente','Organiza pedidos, prepara respostas e encaminha casos que exigem intervenção humana.','fourth'),
('agent-analyst','ANALYST','Agente Analista','CRM e Inteligência de Negócio','Analisa leads, indicadores e actividade comercial sem inventar dados.','third'),
('agent-operations','OPERATIONS','Agente de Operações','Gestão','Organiza tarefas, processos, documentação e acompanhamento operacional.','fourth');
