-- Phase 48: Enterprise CRM schema extension (additive, non-destructive).
-- Preserves leads, client_workspaces, workspace_services, workspace_channels,
-- customer_conversations, customer_messages, customer_appointments and marketing_campaigns.
-- Never merges leads automatically or deletes existing history.
-- Zero invented prices, clients, revenues, margins or accepted proposals.

CREATE TABLE IF NOT EXISTS crm_accounts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT REFERENCES client_workspaces(id) ON DELETE SET NULL,
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 180),
  normalized_name TEXT NOT NULL,
  sector TEXT,
  location TEXT,
  company_size TEXT CHECK(company_size IS NULL OR company_size IN ('solo','micro','small','medium','large','enterprise')),
  website TEXT,
  status TEXT NOT NULL DEFAULT 'prospect' CHECK(status IN ('prospect','qualified_account','active_client','paused','inactive','churned')),
  owner_user_id TEXT,
  owner_agent_code TEXT,
  consent_basis TEXT NOT NULL DEFAULT 'unknown' CHECK(consent_basis IN ('unknown','explicit_consent','contract','legitimate_interest','withdrawn')),
  retention_until TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_crm_accounts_normalized_name ON crm_accounts(normalized_name);
CREATE INDEX IF NOT EXISTS idx_crm_accounts_status ON crm_accounts(status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_crm_accounts_workspace ON crm_accounts(workspace_id);
CREATE INDEX IF NOT EXISTS idx_crm_accounts_owner ON crm_accounts(owner_agent_code, owner_user_id);

CREATE TABLE IF NOT EXISTS crm_contacts (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES crm_accounts(id) ON DELETE CASCADE,
  workspace_id TEXT REFERENCES client_workspaces(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL CHECK(length(trim(full_name)) BETWEEN 2 AND 160),
  job_title TEXT,
  email TEXT,
  normalized_email TEXT,
  phone TEXT,
  preferred_channel TEXT CHECK(preferred_channel IS NULL OR preferred_channel IN ('email','whatsapp','phone','webchat','linkedin','other')),
  consent_status TEXT NOT NULL DEFAULT 'unknown' CHECK(consent_status IN ('unknown','granted','withdrawn')),
  privacy_notice_version TEXT,
  consent_updated_at TEXT,
  retention_until TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_crm_contacts_account ON crm_contacts(account_id);
CREATE INDEX IF NOT EXISTS idx_crm_contacts_email ON crm_contacts(normalized_email);
CREATE INDEX IF NOT EXISTS idx_crm_contacts_workspace ON crm_contacts(workspace_id);
CREATE INDEX IF NOT EXISTS idx_crm_contacts_consent ON crm_contacts(consent_status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_crm_contacts_account_email_unique
  ON crm_contacts(account_id, normalized_email)
  WHERE normalized_email IS NOT NULL AND normalized_email <> '';

-- Append-only consent evidence. Current consent state is a projection of these events;
-- no caller may manufacture consent by setting a CRM contact/lead form field.
CREATE TABLE IF NOT EXISTS crm_consent_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT REFERENCES client_workspaces(id) ON DELETE SET NULL,
  subject_type TEXT NOT NULL CHECK(subject_type IN ('contact','lead')),
  subject_id TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK(length(trim(purpose)) BETWEEN 3 AND 160),
  channel TEXT NOT NULL CHECK(channel IN ('email','whatsapp','phone','webchat','linkedin','other')),
  status TEXT NOT NULL CHECK(status IN ('granted','withdrawn')),
  notice_version TEXT NOT NULL CHECK(length(trim(notice_version)) BETWEEN 1 AND 80),
  occurred_at TEXT NOT NULL,
  source TEXT NOT NULL CHECK(length(trim(source)) BETWEEN 2 AND 120),
  evidence TEXT NOT NULL CHECK(length(trim(evidence)) BETWEEN 5 AND 2000),
  recorded_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_crm_consent_subject ON crm_consent_events(subject_type, subject_id, occurred_at DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_crm_consent_workspace ON crm_consent_events(workspace_id, occurred_at DESC);

CREATE TRIGGER IF NOT EXISTS trg_crm_consent_events_no_update
BEFORE UPDATE ON crm_consent_events
BEGIN
  SELECT RAISE(ABORT, 'CRM_CONSENT_EVENTS_APPEND_ONLY');
END;

CREATE TRIGGER IF NOT EXISTS trg_crm_consent_events_no_delete
BEFORE DELETE ON crm_consent_events
BEGIN
  SELECT RAISE(ABORT, 'CRM_CONSENT_EVENTS_APPEND_ONLY');
END;

CREATE TABLE IF NOT EXISTS crm_services (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 3 AND 160),
  category TEXT NOT NULL CHECK(category IN ('crm_leads','research_editorial','support_automation','paid_traffic_brief','other')),
  description TEXT NOT NULL,
  scope_text TEXT NOT NULL,
  deliverables_json TEXT NOT NULL DEFAULT '[]',
  approved_price_minor INTEGER CHECK(approved_price_minor IS NULL OR approved_price_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'AOA' CHECK(length(currency)=3),
  estimated_cost_minor INTEGER CHECK(estimated_cost_minor IS NULL OR estimated_cost_minor >= 0),
  estimated_margin_bps INTEGER CHECK(estimated_margin_bps IS NULL OR (estimated_margin_bps >= -10000 AND estimated_margin_bps <= 10000)),
  estimated_delivery_days INTEGER CHECK(estimated_delivery_days IS NULL OR (estimated_delivery_days >= 1 AND estimated_delivery_days <= 365)),
  price_status TEXT NOT NULL DEFAULT 'pending_founder_approval' CHECK(price_status IN ('pending_founder_approval','approved','archived')),
  conditions_text TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_crm_services_active ON crm_services(active, category);

CREATE TABLE IF NOT EXISTS crm_opportunities (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES crm_accounts(id) ON DELETE CASCADE,
  contact_id TEXT REFERENCES crm_contacts(id) ON DELETE SET NULL,
  lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
  service_id TEXT REFERENCES crm_services(id) ON DELETE SET NULL,
  workspace_id TEXT REFERENCES client_workspaces(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 3 AND 180),
  stage TEXT NOT NULL DEFAULT 'discovery' CHECK(stage IN ('discovery','qualification','proposal_draft','proposal_sent','negotiation','won','lost','paused')),
  estimated_value_minor INTEGER CHECK(estimated_value_minor IS NULL OR estimated_value_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'AOA' CHECK(length(currency)=3),
  value_status TEXT NOT NULL DEFAULT 'unpriced' CHECK(value_status IN ('unpriced','estimated','approved','realized')),
  probability_pct INTEGER NOT NULL DEFAULT 10 CHECK(probability_pct BETWEEN 0 AND 100),
  expected_close_date TEXT,
  owner_user_id TEXT,
  owner_agent_code TEXT,
  next_step TEXT,
  next_step_due_at TEXT,
  loss_reason TEXT,
  source TEXT NOT NULL DEFAULT 'manual',
  consent_status TEXT NOT NULL DEFAULT 'unknown' CHECK(consent_status IN ('unknown','granted','withdrawn')),
  score INTEGER NOT NULL DEFAULT 0 CHECK(score BETWEEN 0 AND 100),
  score_evidence_json TEXT NOT NULL DEFAULT '[]',
  retention_until TEXT,
  closed_at TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_crm_opportunities_stage ON crm_opportunities(stage, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_crm_opportunities_account ON crm_opportunities(account_id);
CREATE INDEX IF NOT EXISTS idx_crm_opportunities_lead ON crm_opportunities(lead_id);
CREATE INDEX IF NOT EXISTS idx_crm_opportunities_workspace ON crm_opportunities(workspace_id);
CREATE INDEX IF NOT EXISTS idx_crm_opportunities_owner ON crm_opportunities(owner_agent_code, owner_user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_crm_opportunities_lead_unique
  ON crm_opportunities(lead_id)
  WHERE lead_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS crm_activities (
  id TEXT PRIMARY KEY,
  account_id TEXT REFERENCES crm_accounts(id) ON DELETE CASCADE,
  contact_id TEXT REFERENCES crm_contacts(id) ON DELETE SET NULL,
  lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
  opportunity_id TEXT REFERENCES crm_opportunities(id) ON DELETE SET NULL,
  workspace_id TEXT REFERENCES client_workspaces(id) ON DELETE SET NULL,
  activity_type TEXT NOT NULL CHECK(activity_type IN ('call','meeting','message','note','task','status_change','proposal_event','post_sale')),
  subject TEXT NOT NULL CHECK(length(trim(subject)) BETWEEN 2 AND 180),
  summary TEXT NOT NULL DEFAULT '',
  direction TEXT NOT NULL DEFAULT 'internal' CHECK(direction IN ('inbound','outbound','internal')),
  outcome TEXT,
  due_at TEXT,
  completed_at TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','completed','cancelled')),
  owner_user_id TEXT,
  owner_agent_code TEXT,
  visibility TEXT NOT NULL DEFAULT 'internal' CHECK(visibility IN ('internal','workspace')),
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_crm_activities_account ON crm_activities(account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_crm_activities_opportunity ON crm_activities(opportunity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_crm_activities_lead ON crm_activities(lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_crm_activities_due ON crm_activities(status, due_at);
CREATE INDEX IF NOT EXISTS idx_crm_activities_workspace ON crm_activities(workspace_id, created_at DESC);

CREATE TABLE IF NOT EXISTS crm_proposals (
  id TEXT PRIMARY KEY,
  opportunity_id TEXT NOT NULL REFERENCES crm_opportunities(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES crm_accounts(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 1 CHECK(version >= 1),
  title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 3 AND 180),
  scope_text TEXT NOT NULL,
  deliverables_json TEXT NOT NULL DEFAULT '[]',
  total_value_minor INTEGER CHECK(total_value_minor IS NULL OR total_value_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'AOA' CHECK(length(currency)=3),
  estimated_cost_minor INTEGER CHECK(estimated_cost_minor IS NULL OR estimated_cost_minor >= 0),
  margin_bps INTEGER CHECK(margin_bps IS NULL OR (margin_bps >= -10000 AND margin_bps <= 10000)),
  valid_until TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','internal_review','pending_founder_approval','approved_for_send','sent','accepted','rejected','expired')),
  approval_id TEXT,
  conditions_text TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(opportunity_id, version)
);

CREATE INDEX IF NOT EXISTS idx_crm_proposals_status ON crm_proposals(status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_crm_proposals_account ON crm_proposals(account_id);

CREATE TABLE IF NOT EXISTS crm_post_sale_records (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES crm_accounts(id) ON DELETE CASCADE,
  workspace_id TEXT REFERENCES client_workspaces(id) ON DELETE SET NULL,
  opportunity_id TEXT REFERENCES crm_opportunities(id) ON DELETE SET NULL,
  record_type TEXT NOT NULL CHECK(record_type IN ('onboarding','check_in','satisfaction','complaint','renewal','expansion')),
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','resolved','closed')),
  satisfaction_score INTEGER CHECK(satisfaction_score IS NULL OR satisfaction_score BETWEEN 1 AND 5),
  summary TEXT NOT NULL,
  next_action TEXT,
  next_action_due_at TEXT,
  owner_user_id TEXT,
  owner_agent_code TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_crm_post_sale_account ON crm_post_sale_records(account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_crm_post_sale_status ON crm_post_sale_records(status, next_action_due_at);
CREATE INDEX IF NOT EXISTS idx_crm_post_sale_workspace ON crm_post_sale_records(workspace_id);

-- Seed 3 initial commercial offers strictly without invented prices, costs, margins or SLAs.
INSERT OR IGNORE INTO crm_services(
  id, code, name, category, description, scope_text, deliverables_json,
  approved_price_minor, currency, estimated_cost_minor, estimated_margin_bps,
  estimated_delivery_days, price_status, conditions_text, active, created_by
) VALUES
(
  'svc-pechoty-crm-leads-v1',
  'crm_qualificacao_leads',
  'Organização Comercial e Qualificação de Leads (CRM Inteligente)',
  'crm_leads',
  'Estruturação do funil comercial, deduplicação, scoring explicável e preparação interna de abordagem para equipas comerciais em Angola e mercados lusófonos.',
  'Âmbito inicial: diagnóstico de captação, configuração de etapas do funil, regras de qualificação com critérios explícitos e preparação de guião de seguimento. Não inclui envio automático de mensagens, compras de listas ou garantia de vendas.',
  '["Diagnóstico do processo comercial actual","Estrutura de etapas, critérios de qualificação e deduplicação","Guiões internos de contacto e proposta em rascunho","Relatório de entrega e aceitação"]',
  NULL, 'AOA', NULL, NULL, NULL, 'pending_founder_approval',
  'Preço, custos, margem, SLA e condições comerciais por aprovar pelo Fundador antes de qualquer proposta externa.',
  1, 'migration:0048'
),
(
  'svc-pechoty-pesquisa-editorial-v1',
  'pesquisa_editorial_assistida',
  'Pesquisa de Mercado e Pacote Editorial Assistido por IA',
  'research_editorial',
  'Levantamento de mercado com fontes verificáveis e criação de rascunhos editoriais adaptados aos canais digitais do cliente (texto, guião curto, legenda, CTA e prompts visuais originais).',
  'Âmbito inicial: pesquisa documental baseada em fontes públicas verificadas e elaboração de rascunhos internos para revisão humana. Não inclui publicação automática, compra de media paga, renderização de vídeo final nem uso de activos sem licença.',
  '["Brief de pesquisa com fontes e datas verificadas","Calendário editorial sugerido em rascunho","Rascunhos de guiões curtos, legendas SEO e CTAs","Prompts originais de imagem e vídeo para produção assistida"]',
  NULL, 'AOA', NULL, NULL, NULL, 'pending_founder_approval',
  'Preço, custos, margem, volume mensal e SLA por aprovar pelo Fundador antes de qualquer proposta externa.',
  1, 'migration:0048'
),
(
  'svc-pechoty-atendimento-operacoes-v1',
  'atendimento_assistido_processos',
  'Atendimento Inicial Assistido e Estruturação de Processos',
  'support_automation',
  'Organização de triagem de pedidos, fluxos de atendimento com revisão humana, base de respostas aprovadas e documentação operacional interna.',
  'Âmbito inicial: mapeamento de perguntas frequentes aprovadas, fluxo de escalonamento humano, estrutura de workspace e documentação SOP. Integrações externas (ex.: WhatsApp Cloud API) dependem de conta verificada, credenciais e aprovação separada.',
  '["Mapa de fluxos de triagem e escalonamento humano","Base de respostas aprovadas em formato documental","Checklist de consentimento, privacidade e retenção","Relatório de entrega e critérios de aceitação"]',
  NULL, 'AOA', NULL, NULL, NULL, 'pending_founder_approval',
  'Preço, custos, margem, SLA e requisitos de integração por aprovar pelo Fundador antes de qualquer proposta externa.',
  1, 'migration:0048'
);

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES(
  '0048_enterprise_crm',
  NULL,
  'Adds additive enterprise CRM tables (accounts, contacts, services, opportunities, activities, proposals, post_sale) and 3 unpriced initial offers pending Founder approval.'
);
