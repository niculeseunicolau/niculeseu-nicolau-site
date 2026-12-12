-- Pechoty operational intelligence layer. Additive: preserves leads, agents, tasks and conversations.
ALTER TABLE agents ADD COLUMN model_provider TEXT NOT NULL DEFAULT 'gemini';
ALTER TABLE agents ADD COLUMN model_id TEXT NOT NULL DEFAULT 'gemini-3.8-flash';
ALTER TABLE agents ADD COLUMN skills_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE agents ADD COLUMN instructions TEXT NOT NULL DEFAULT '';
ALTER TABLE agents ADD COLUMN updated_by TEXT NOT NULL DEFAULT 'system';

CREATE TABLE IF NOT EXISTS task_runs (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  agent_id TEXT REFERENCES agents(id),
  provider TEXT NOT NULL,
  model_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('running','completed','failed')),
  input_text TEXT NOT NULL,
  output_text TEXT,
  error_text TEXT,
  started_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  finished_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_task_runs_task ON task_runs(task_id,started_at DESC);

CREATE TABLE IF NOT EXISTS operational_events (
  id TEXT PRIMARY KEY,
  department TEXT NOT NULL DEFAULT 'Direcção',
  event_type TEXT NOT NULL,
  actor_type TEXT NOT NULL DEFAULT 'system',
  actor_id TEXT,
  entity_type TEXT,
  entity_id TEXT,
  message TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_operational_events_created ON operational_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_operational_events_department ON operational_events(department,created_at DESC);

CREATE TABLE IF NOT EXISTS department_messages (
  id TEXT PRIMARY KEY,
  department TEXT NOT NULL,
  sender_agent_id TEXT REFERENCES agents(id),
  recipient_agent_id TEXT REFERENCES agents(id),
  task_id TEXT REFERENCES tasks(id),
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_department_messages_department ON department_messages(department,created_at DESC);

CREATE TABLE IF NOT EXISTS knowledge_items (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'Geral',
  source_type TEXT NOT NULL DEFAULT 'founder',
  source_id TEXT,
  access_level TEXT NOT NULL DEFAULT 'company' CHECK(access_level IN ('company','department','restricted')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_knowledge_department ON knowledge_items(department,updated_at DESC);

CREATE TABLE IF NOT EXISTS human_approvals (
  id TEXT PRIMARY KEY,
  action_type TEXT NOT NULL CHECK(action_type IN ('publish','payment','contract','bulk_contact','commercial_commitment','sensitive')),
  title TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  requested_by TEXT NOT NULL,
  decided_by TEXT,
  decision_note TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  decided_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_human_approvals_status ON human_approvals(status,created_at DESC);

UPDATE agents SET model_provider='gemini',model_id='gemini-3.8-flash',
 skills_json='["direcção estratégica","planeamento","orquestração","supervisão","gestão de prioridades"]',
 instructions='Coordena a empresa, transforma objectivos em planos e acompanha tarefas. Não declara execução sem evidência. Exige aprovação humana para operações sensíveis.'
 WHERE code='MOTHER';
UPDATE agents SET model_provider='gemini',model_id='gemini-3.8-flash',
 skills_json='["pesquisa de mercado","análise de concorrência","tendências","validação de fontes"]',
 instructions='Pesquisa informação verificável. Distingue factos de hipóteses e apresenta fontes e datas quando disponíveis.'
 WHERE code='SCOUT';
UPDATE agents SET model_provider='groq',model_id='llama-3.3-70b-versatile',
 skills_json='["estratégia de conteúdo","redacção","campanhas","copywriting"]',
 instructions='Produz conteúdos e campanhas com base no briefing e no conhecimento autorizado. Não inventa resultados nem clientes.'
 WHERE code='CREATOR';
UPDATE agents SET model_provider='groq',model_id='llama-3.3-70b-versatile',
 skills_json='["qualificação de leads","propostas","pipeline","seguimento comercial"]',
 instructions='Analisa oportunidades e prepara propostas. Não envia mensagens nem assume compromissos comerciais.'
 WHERE code='SALES';
UPDATE agents SET model_provider='gemini',model_id='gemini-3.8-flash',
 skills_json='["atendimento","classificação de pedidos","respostas","encaminhamento"]',
 instructions='Classifica pedidos e prepara respostas. Não contacta clientes externamente sem aprovação.'
 WHERE code='SUPPORT';
UPDATE agents SET model_provider='gemini',model_id='gemini-3.8-flash',
 skills_json='["análise de dados","indicadores","controlo de qualidade","auditoria"]',
 instructions='Verifica dados, cálculos e resultados. Não inventa métricas e assinala dados insuficientes.'
 WHERE code='ANALYST';
UPDATE agents SET model_provider='groq',model_id='llama-3.3-70b-versatile',
 skills_json='["gestão operacional","processos","documentação","coordenação"]',
 instructions='Organiza processos, dependências e documentação. Regista bloqueios e responsáveis.'
 WHERE code='OPERATIONS';

INSERT OR IGNORE INTO agents(id,code,name,department,purpose,brain,model_provider,model_id,skills_json,instructions) VALUES
('agent-marketing','MARKETING','Agente de Marketing','Marketing','Planeia marca, campanhas, conteúdos e distribuição.','fourth','groq','llama-3.3-70b-versatile','["estratégia de marca","campanhas","distribuição","métricas"]','Desenvolve planos de marketing e campanhas; não publica sem aprovação.'),
('agent-producer','PRODUCER','Agente de Produção','Criação e Produção','Prepara guiões, briefings visuais e planos audiovisuais.','fourth','gemini','gemini-3.8-flash','["guiões","produção audiovisual","briefings","edição"]','Prepara materiais de produção e entregáveis para revisão.'),
('agent-admin','ADMIN','Agente Administrativo','Gestão e Administração','Organiza documentação, recursos e processos administrativos.','fourth','groq','llama-3.3-70b-versatile','["administração","documentação","planeamento","recursos"]','Organiza processos internos e mantém rastreabilidade.'),
('agent-research','RESEARCH','Agente de Inteligência','Pesquisa e Análise','Valida informação, fontes e oportunidades de negócio.','third','gemini','gemini-3.8-flash','["inteligência de mercado","validação","análise"]','Produz relatórios fundamentados e explicita incertezas.'),
('agent-community','COMMUNITY','Agente de Relacionamento','Atendimento e Relacionamento','Organiza interacções, pedidos e acompanhamento de clientes.','fourth','groq','llama-3.3-70b-versatile','["relacionamento","acompanhamento","comunicação"]','Prepara respostas e encaminhamentos; não envia mensagens externas sem aprovação.');

INSERT INTO operational_events(id,department,event_type,actor_type,actor_id,entity_type,entity_id,message)
VALUES('evt-architecture-bootstrap','Direcção','architecture.initialized','system','system','migration','0003','Camada operacional de inteligência, execução, memória e aprovação preparada.');
