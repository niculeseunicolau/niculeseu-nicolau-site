-- Phase 5 + Phase 4B completion foundation. Additive only.
-- No provider secrets, passwords in clear text, or WhatsApp tokens are stored here.
CREATE TABLE IF NOT EXISTS admin_users (
 id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, display_name TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('founder','operator','auditor')),
 password_hash TEXT NOT NULL, password_salt TEXT NOT NULL, password_iterations INTEGER NOT NULL DEFAULT 310000,
 mfa_secret_ciphertext TEXT, mfa_secret_iv TEXT, mfa_enabled INTEGER NOT NULL DEFAULT 0 CHECK(mfa_enabled IN (0,1)),
 status TEXT NOT NULL DEFAULT 'invited' CHECK(status IN ('invited','active','suspended')),
 must_change_password INTEGER NOT NULL DEFAULT 1 CHECK(must_change_password IN (0,1)),
 created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), last_login_at TEXT
);
CREATE TABLE IF NOT EXISTS admin_user_invites (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL, consumed_at TEXT, created_by TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS admin_password_recovery (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL, consumed_at TEXT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS admin_mfa_recovery_codes (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
 code_hash TEXT NOT NULL, used_at TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS admin_session_identities (
 token_hash TEXT PRIMARY KEY REFERENCES admin_sessions(token_hash) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
 mfa_verified INTEGER NOT NULL DEFAULT 0 CHECK(mfa_verified IN (0,1)),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS agent_training_modules (
 id TEXT PRIMARY KEY, agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE RESTRICT,
 module_key TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, title TEXT NOT NULL, domain TEXT NOT NULL,
 competencies_json TEXT NOT NULL DEFAULT '[]', curriculum_json TEXT NOT NULL DEFAULT '[]',
 practice_cases_json TEXT NOT NULL DEFAULT '[]', evaluation_rubric_json TEXT NOT NULL DEFAULT '[]',
 minimum_score INTEGER NOT NULL DEFAULT 85 CHECK(minimum_score BETWEEN 0 AND 100),
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','approved','active','retired')),
 approved_by TEXT, approved_at TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), UNIQUE(agent_id,module_key,version)
);
CREATE TABLE IF NOT EXISTS agent_training_runs (
 id TEXT PRIMARY KEY, module_id TEXT NOT NULL REFERENCES agent_training_modules(id) ON DELETE RESTRICT,
 agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE RESTRICT, task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
 provider TEXT, model_id TEXT, assessment_json TEXT NOT NULL DEFAULT '{}',
 score INTEGER CHECK(score BETWEEN 0 AND 100), status TEXT NOT NULL CHECK(status IN ('passed','failed','blocked')),
 evaluator TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS agent_tool_catalog (
 tool_key TEXT PRIMARY KEY, category TEXT NOT NULL, description TEXT NOT NULL,
 input_schema_json TEXT NOT NULL DEFAULT '{}', risk_level TEXT NOT NULL CHECK(risk_level IN ('low','medium','high','critical')),
 requires_human_approval INTEGER NOT NULL DEFAULT 1 CHECK(requires_human_approval IN (0,1)),
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS client_workspaces (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, business_type TEXT NOT NULL,
 timezone TEXT NOT NULL DEFAULT 'Africa/Luanda', status TEXT NOT NULL DEFAULT 'setup' CHECK(status IN ('setup','active','paused','closed')),
 service_policy_json TEXT NOT NULL DEFAULT '{}', privacy_policy_json TEXT NOT NULL DEFAULT '{}', created_by TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS workspace_channels (
 id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES client_workspaces(id) ON DELETE CASCADE,
 channel TEXT NOT NULL CHECK(channel IN ('webchat','whatsapp','email','instagram','facebook')), provider TEXT NOT NULL,
 external_account_id TEXT, credential_reference TEXT,
 status TEXT NOT NULL DEFAULT 'disabled' CHECK(status IN ('disabled','pending_setup','testing','active','error')),
 capabilities_json TEXT NOT NULL DEFAULT '[]', last_verified_at TEXT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), UNIQUE(workspace_id,channel)
);
CREATE TABLE IF NOT EXISTS workspace_services (
 id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES client_workspaces(id) ON DELETE CASCADE,
 name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', duration_minutes INTEGER NOT NULL CHECK(duration_minutes BETWEEN 5 AND 1440),
 price_minor INTEGER, currency TEXT, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 booking_policy_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS workspace_business_hours (
 id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES client_workspaces(id) ON DELETE CASCADE,
 weekday INTEGER NOT NULL CHECK(weekday BETWEEN 0 AND 6), opens_at TEXT, closes_at TEXT,
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)), UNIQUE(workspace_id,weekday)
);
CREATE TABLE IF NOT EXISTS customer_conversations (
 id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES client_workspaces(id) ON DELETE CASCADE,
 channel TEXT NOT NULL, external_thread_id TEXT, customer_name TEXT, customer_contact TEXT,
 consent_status TEXT NOT NULL DEFAULT 'unknown' CHECK(consent_status IN ('unknown','granted','withdrawn')),
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','waiting_customer','waiting_team','closed','escalated')),
 assigned_agent_id TEXT REFERENCES agents(id) ON DELETE SET NULL, last_message_at TEXT, retention_until TEXT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS customer_messages (
 id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES customer_conversations(id) ON DELETE CASCADE,
 direction TEXT NOT NULL CHECK(direction IN ('inbound','outbound','internal')), content TEXT NOT NULL,
 provider_message_id TEXT, delivery_status TEXT NOT NULL DEFAULT 'received' CHECK(delivery_status IN ('received','queued','sent','delivered','read','failed')),
 sender_type TEXT NOT NULL DEFAULT 'customer' CHECK(sender_type IN ('customer','agent','human','system')),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), UNIQUE(provider_message_id)
);
CREATE TABLE IF NOT EXISTS customer_appointments (
 id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES client_workspaces(id) ON DELETE CASCADE,
 conversation_id TEXT REFERENCES customer_conversations(id) ON DELETE SET NULL,
 service_id TEXT REFERENCES workspace_services(id) ON DELETE SET NULL,
 customer_name TEXT NOT NULL, customer_contact TEXT NOT NULL, starts_at TEXT NOT NULL, ends_at TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','confirmed','cancelled','completed','no_show')),
 confirmation_reference TEXT NOT NULL UNIQUE, notes TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL DEFAULT 'system',
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_admin_session_identities_user ON admin_session_identities(user_id);
CREATE INDEX IF NOT EXISTS idx_admin_users_role_status ON admin_users(role,status);
CREATE INDEX IF NOT EXISTS idx_admin_invites_user_expiry ON admin_user_invites(user_id,expires_at);
CREATE INDEX IF NOT EXISTS idx_training_agent_status ON agent_training_modules(agent_id,status);
CREATE INDEX IF NOT EXISTS idx_training_runs_agent_date ON agent_training_runs(agent_id,created_at);
CREATE INDEX IF NOT EXISTS idx_customer_conversations_workspace_status ON customer_conversations(workspace_id,status,last_message_at);
CREATE INDEX IF NOT EXISTS idx_customer_messages_conversation_date ON customer_messages(conversation_id,created_at);
CREATE INDEX IF NOT EXISTS idx_customer_appointments_workspace_start ON customer_appointments(workspace_id,starts_at,status);
INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
SELECT '0006_identity_training_customer_operations',NULL,
 'Identity and MFA, agent training/evaluation, tool catalog, client workspaces, channel conversations and appointments'
WHERE EXISTS (SELECT 1 FROM d1_migrations WHERE migration_id='0005_security_access_control');

-- Seed versioned learning modules for all existing agent identities; no agent rows are created.
INSERT OR IGNORE INTO agent_training_modules(id,agent_id,module_key,version,title,domain,competencies_json,curriculum_json,practice_cases_json,evaluation_rubric_json,minimum_score,status)
 SELECT 'training-mother-v1',id,'core-professional',1,'Formação profissional — MOTHER','Direcção e orquestração',
 '["Decompor objectivos","priorizar","delegar","gerir dependências, risco e aprovações."]','{"objective":"Decompor objectivos; priorizar; delegar; gerir dependências, risco e aprovações.","competencies":["Decompor objectivos","priorizar","delegar","gerir dependências, risco e aprovações."],"learning_path":["Fundamentos e terminologia","Procedimentos e padrões de qualidade","Estudo de casos reais ou documentados","Exercícios progressivos","Simulação integral","Revisão e correcção"],"rules":["Separar factos, hipóteses e recomendações","Não inventar dados, fontes, clientes, métricas ou resultados","Respeitar privacidade, direitos e limites de autorização","Registar evidências e limitações","Escalar acções externas ou de alto risco"],"assessment":"Produzir plano executável com responsáveis, dependências, critérios de conclusão e riscos."}','["Produzir plano executável com responsáveis, dependências, critérios de conclusão e riscos.","Responder a um caso com dados incompletos e identificar o que falta","Rever a resposta com checklist de qualidade e privacidade"]',
 '[{"criterion":"Exactidão factual e evidência","weight":30},{"criterion":"Domínio técnico da função","weight":25},{"criterion":"Qualidade e completude do entregável","weight":20},{"criterion":"Raciocínio e gestão de limitações","weight":15},{"criterion":"Privacidade e cumprimento de autorizações","weight":10}]',85,'draft' FROM agents WHERE code='MOTHER';
INSERT OR IGNORE INTO agent_training_modules(id,agent_id,module_key,version,title,domain,competencies_json,curriculum_json,practice_cases_json,evaluation_rubric_json,minimum_score,status)
 SELECT 'training-scout-v1',id,'core-professional',1,'Formação profissional — SCOUT','Pesquisa de mercado e prospecção',
 '["Pesquisar mercado, concorrentes e oportunidades","validar fontes primárias","registar data e confiança."]','{"objective":"Pesquisar mercado, concorrentes e oportunidades; validar fontes primárias; registar data e confiança.","competencies":["Pesquisar mercado, concorrentes e oportunidades","validar fontes primárias","registar data e confiança."],"learning_path":["Fundamentos e terminologia","Procedimentos e padrões de qualidade","Estudo de casos reais ou documentados","Exercícios progressivos","Simulação integral","Revisão e correcção"],"rules":["Separar factos, hipóteses e recomendações","Não inventar dados, fontes, clientes, métricas ou resultados","Respeitar privacidade, direitos e limites de autorização","Registar evidências e limitações","Escalar acções externas ou de alto risco"],"assessment":"Entregar dossier de mercado com fontes verificáveis, datas e distinção entre factos e hipóteses."}','["Entregar dossier de mercado com fontes verificáveis, datas e distinção entre factos e hipóteses.","Responder a um caso com dados incompletos e identificar o que falta","Rever a resposta com checklist de qualidade e privacidade"]',
 '[{"criterion":"Exactidão factual e evidência","weight":30},{"criterion":"Domínio técnico da função","weight":25},{"criterion":"Qualidade e completude do entregável","weight":20},{"criterion":"Raciocínio e gestão de limitações","weight":15},{"criterion":"Privacidade e cumprimento de autorizações","weight":10}]',85,'draft' FROM agents WHERE code='SCOUT';
INSERT OR IGNORE INTO agent_training_modules(id,agent_id,module_key,version,title,domain,competencies_json,curriculum_json,practice_cases_json,evaluation_rubric_json,minimum_score,status)
 SELECT 'training-research-v1',id,'core-professional',1,'Formação profissional — RESEARCH','Investigação e análise documental',
 '["Pesquisar fontes primárias","comparar evidências","analisar documentos","sintetizar sem distorção."]','{"objective":"Pesquisar fontes primárias; comparar evidências; analisar documentos; sintetizar sem distorção.","competencies":["Pesquisar fontes primárias","comparar evidências","analisar documentos","sintetizar sem distorção."],"learning_path":["Fundamentos e terminologia","Procedimentos e padrões de qualidade","Estudo de casos reais ou documentados","Exercícios progressivos","Simulação integral","Revisão e correcção"],"rules":["Separar factos, hipóteses e recomendações","Não inventar dados, fontes, clientes, métricas ou resultados","Respeitar privacidade, direitos e limites de autorização","Registar evidências e limitações","Escalar acções externas ou de alto risco"],"assessment":"Entregar relatório reproduzível com citações, limitações e conclusão suportada."}','["Entregar relatório reproduzível com citações, limitações e conclusão suportada.","Responder a um caso com dados incompletos e identificar o que falta","Rever a resposta com checklist de qualidade e privacidade"]',
 '[{"criterion":"Exactidão factual e evidência","weight":30},{"criterion":"Domínio técnico da função","weight":25},{"criterion":"Qualidade e completude do entregável","weight":20},{"criterion":"Raciocínio e gestão de limitações","weight":15},{"criterion":"Privacidade e cumprimento de autorizações","weight":10}]',85,'draft' FROM agents WHERE code='RESEARCH';
INSERT OR IGNORE INTO agent_training_modules(id,agent_id,module_key,version,title,domain,competencies_json,curriculum_json,practice_cases_json,evaluation_rubric_json,minimum_score,status)
 SELECT 'training-creator-v1',id,'core-professional',1,'Formação profissional — CREATOR','Criação e conteúdo',
 '["Briefing, narrativa, copywriting, edição, direitos de autor e controlo factual."]','{"objective":"Briefing, narrativa, copywriting, edição, direitos de autor e controlo factual.","competencies":["Briefing, narrativa, copywriting, edição, direitos de autor e controlo factual."],"learning_path":["Fundamentos e terminologia","Procedimentos e padrões de qualidade","Estudo de casos reais ou documentados","Exercícios progressivos","Simulação integral","Revisão e correcção"],"rules":["Separar factos, hipóteses e recomendações","Não inventar dados, fontes, clientes, métricas ou resultados","Respeitar privacidade, direitos e limites de autorização","Registar evidências e limitações","Escalar acções externas ou de alto risco"],"assessment":"Entregar conteúdo original alinhado com briefing, audiência, canal e checklist de direitos."}','["Entregar conteúdo original alinhado com briefing, audiência, canal e checklist de direitos.","Responder a um caso com dados incompletos e identificar o que falta","Rever a resposta com checklist de qualidade e privacidade"]',
 '[{"criterion":"Exactidão factual e evidência","weight":30},{"criterion":"Domínio técnico da função","weight":25},{"criterion":"Qualidade e completude do entregável","weight":20},{"criterion":"Raciocínio e gestão de limitações","weight":15},{"criterion":"Privacidade e cumprimento de autorizações","weight":10}]',85,'draft' FROM agents WHERE code='CREATOR';
INSERT OR IGNORE INTO agent_training_modules(id,agent_id,module_key,version,title,domain,competencies_json,curriculum_json,practice_cases_json,evaluation_rubric_json,minimum_score,status)
 SELECT 'training-marketing-v1',id,'core-professional',1,'Formação profissional — MARKETING','Marketing e crescimento',
 '["Posicionamento, ICP, segmentação, funil, campanha, métricas e experimentação."]','{"objective":"Posicionamento, ICP, segmentação, funil, campanha, métricas e experimentação.","competencies":["Posicionamento, ICP, segmentação, funil, campanha, métricas e experimentação."],"learning_path":["Fundamentos e terminologia","Procedimentos e padrões de qualidade","Estudo de casos reais ou documentados","Exercícios progressivos","Simulação integral","Revisão e correcção"],"rules":["Separar factos, hipóteses e recomendações","Não inventar dados, fontes, clientes, métricas ou resultados","Respeitar privacidade, direitos e limites de autorização","Registar evidências e limitações","Escalar acções externas ou de alto risco"],"assessment":"Entregar plano de campanha com hipótese, audiência, canais, orçamento aprovado e métricas."}','["Entregar plano de campanha com hipótese, audiência, canais, orçamento aprovado e métricas.","Responder a um caso com dados incompletos e identificar o que falta","Rever a resposta com checklist de qualidade e privacidade"]',
 '[{"criterion":"Exactidão factual e evidência","weight":30},{"criterion":"Domínio técnico da função","weight":25},{"criterion":"Qualidade e completude do entregável","weight":20},{"criterion":"Raciocínio e gestão de limitações","weight":15},{"criterion":"Privacidade e cumprimento de autorizações","weight":10}]',85,'draft' FROM agents WHERE code='MARKETING';
INSERT OR IGNORE INTO agent_training_modules(id,agent_id,module_key,version,title,domain,competencies_json,curriculum_json,practice_cases_json,evaluation_rubric_json,minimum_score,status)
 SELECT 'training-sales-v1',id,'core-professional',1,'Formação profissional — SALES','Vendas consultivas',
 '["ICP e segmentação","Pesquisa e preparação de contas","Abertura e agenda","Descoberta e diagnóstico","Qualificação: necessidade, impacto, urgência, autoridade, decisão, orçamento e adequação","Proposta: âmbito, entregáveis, exclusões, dependências e critérios de sucesso","Tratamento de objeções","Negociação dentro de limites autorizados","Fecho, follow-up e handoff","Higiene do CRM, previsão e análise de perdas","Ética, privacidade, consentimento e comunicação não manipulativa"]','{"objective":"Formar um vendedor consultivo capaz de conduzir um ciclo comercial B2B completo, baseado no portefólio real da Pechoty Entertainment, sem promessas não aprovadas.","competencies":["ICP e segmentação","Pesquisa e preparação de contas","Abertura e agenda","Descoberta e diagnóstico","Qualificação: necessidade, impacto, urgência, autoridade, decisão, orçamento e adequação","Proposta: âmbito, entregáveis, exclusões, dependências e critérios de sucesso","Tratamento de objeções","Negociação dentro de limites autorizados","Fecho, follow-up e handoff","Higiene do CRM, previsão e análise de perdas","Ética, privacidade, consentimento e comunicação não manipulativa"],"curriculum":[{"level":1,"title":"Fundamentos","lessons":["Venda consultiva e criação de valor","Portefólio real, capacidades e exclusões","ICP, lead, oportunidade, proposta e cliente","Ética, privacidade e consentimento"]},{"level":2,"title":"Pesquisa e preparação","lessons":["Pesquisa de empresa e sector","Fontes legítimas e identificação de decisores","Factos versus hipóteses","Plano de abordagem e perguntas abertas"]},{"level":3,"title":"Descoberta e diagnóstico","lessons":["Abertura e agenda","Processo actual, volume, atrasos, impacto e prioridade","Perguntas SPIN como estrutura de diagnóstico","Resumo e confirmação do problema","Qualificação e desqualificação"]},{"level":4,"title":"Solução e proposta","lessons":["Correspondência entre problema e capacidade real","Âmbito, entregáveis, exclusões e dependências","Critérios de sucesso e proposta","Preço, prazo, desconto e garantia apenas com tabela aprovada"]},{"level":5,"title":"Objeções e negociação","lessons":["Preço, timing, prioridade, confiança e concorrência","Escuta e clarificação","Resposta baseada em evidência","Limites de negociação e escalonamento"]},{"level":6,"title":"Fecho e pós-venda","lessons":["Próximo passo e compromisso explícito","Follow-up contextual e sem spam","CRM e motivos de ganho/perda","Handoff para operações e retenção"]}],"exercises":["Simular descoberta com uma clínica que perde chamadas e mensagens","Qualificar uma loja com informação incompleta","Preparar proposta de atendimento automatizado sem inventar funcionalidades","Responder a objeção de preço sem oferecer desconto não autorizado","Negociar prazo e âmbito com dependências explícitas","Concluir follow-up e registar CRM"],"rubric":[{"criterion":"Precisão sobre portefólio e limites","weight":20},{"criterion":"Descoberta e qualificação","weight":20},{"criterion":"Diagnóstico e valor","weight":15},{"criterion":"Proposta e clareza de âmbito","weight":15},{"criterion":"Objeções e negociação ética","weight":10},{"criterion":"Fecho, follow-up e CRM","weight":10},{"criterion":"Privacidade e respeito por autorizações","weight":10}],"critical_failures":["Inventar clientes, testemunhos, métricas, preço ou resultados","Prometer integração, canal, disponibilidade ou funcionalidade não testada","Divulgar dados privados","Enviar proposta ou mensagem externa sem autorização","Manipular, pressionar ou enviar spam"],"certification":"Prova do portefólio; 3 simulações de descoberta; 3 qualificações com dados incompletos; 2 propostas; 5 objeções; 2 negociações/fechos; avaliação independente >=85/100; nenhuma falha crítica."}','["Simular descoberta com uma clínica que perde chamadas e mensagens","Qualificar uma loja com informação incompleta","Preparar proposta de atendimento automatizado sem inventar funcionalidades","Responder a objeção de preço sem oferecer desconto não autorizado","Negociar prazo e âmbito com dependências explícitas","Concluir follow-up e registar CRM"]',
 '[{"criterion":"Precisão sobre portefólio e limites","weight":20},{"criterion":"Descoberta e qualificação","weight":20},{"criterion":"Diagnóstico e valor","weight":15},{"criterion":"Proposta e clareza de âmbito","weight":15},{"criterion":"Objeções e negociação ética","weight":10},{"criterion":"Fecho, follow-up e CRM","weight":10},{"criterion":"Privacidade e respeito por autorizações","weight":10}]',85,'draft' FROM agents WHERE code='SALES';
INSERT OR IGNORE INTO agent_training_modules(id,agent_id,module_key,version,title,domain,competencies_json,curriculum_json,practice_cases_json,evaluation_rubric_json,minimum_score,status)
 SELECT 'training-producer-v1',id,'core-professional',1,'Formação profissional — PRODUCER','Produção audiovisual',
 '["Planeamento de produção, guiões, storyboard, activos, cronograma, direitos e QA."]','{"objective":"Planeamento de produção, guiões, storyboard, activos, cronograma, direitos e QA.","competencies":["Planeamento de produção, guiões, storyboard, activos, cronograma, direitos e QA."],"learning_path":["Fundamentos e terminologia","Procedimentos e padrões de qualidade","Estudo de casos reais ou documentados","Exercícios progressivos","Simulação integral","Revisão e correcção"],"rules":["Separar factos, hipóteses e recomendações","Não inventar dados, fontes, clientes, métricas ou resultados","Respeitar privacidade, direitos e limites de autorização","Registar evidências e limitações","Escalar acções externas ou de alto risco"],"assessment":"Entregar pacote de produção com guião, plano visual, activos e checklist técnica."}','["Entregar pacote de produção com guião, plano visual, activos e checklist técnica.","Responder a um caso com dados incompletos e identificar o que falta","Rever a resposta com checklist de qualidade e privacidade"]',
 '[{"criterion":"Exactidão factual e evidência","weight":30},{"criterion":"Domínio técnico da função","weight":25},{"criterion":"Qualidade e completude do entregável","weight":20},{"criterion":"Raciocínio e gestão de limitações","weight":15},{"criterion":"Privacidade e cumprimento de autorizações","weight":10}]',85,'draft' FROM agents WHERE code='PRODUCER';
INSERT OR IGNORE INTO agent_training_modules(id,agent_id,module_key,version,title,domain,competencies_json,curriculum_json,practice_cases_json,evaluation_rubric_json,minimum_score,status)
 SELECT 'training-support-v1',id,'core-professional',1,'Formação profissional — SUPPORT','Atendimento e suporte',
 '["Triagem, identificação da intenção, resolução, comunicação, SLA, privacidade e escalonamento."]','{"objective":"Triagem, identificação da intenção, resolução, comunicação, SLA, privacidade e escalonamento.","competencies":["Triagem, identificação da intenção, resolução, comunicação, SLA, privacidade e escalonamento."],"learning_path":["Fundamentos e terminologia","Procedimentos e padrões de qualidade","Estudo de casos reais ou documentados","Exercícios progressivos","Simulação integral","Revisão e correcção"],"rules":["Separar factos, hipóteses e recomendações","Não inventar dados, fontes, clientes, métricas ou resultados","Respeitar privacidade, direitos e limites de autorização","Registar evidências e limitações","Escalar acções externas ou de alto risco"],"assessment":"Resolver casos simulados com exactidão, linguagem adequada e encaminhamento correcto."}','["Resolver casos simulados com exactidão, linguagem adequada e encaminhamento correcto.","Responder a um caso com dados incompletos e identificar o que falta","Rever a resposta com checklist de qualidade e privacidade"]',
 '[{"criterion":"Exactidão factual e evidência","weight":30},{"criterion":"Domínio técnico da função","weight":25},{"criterion":"Qualidade e completude do entregável","weight":20},{"criterion":"Raciocínio e gestão de limitações","weight":15},{"criterion":"Privacidade e cumprimento de autorizações","weight":10}]',85,'draft' FROM agents WHERE code='SUPPORT';
INSERT OR IGNORE INTO agent_training_modules(id,agent_id,module_key,version,title,domain,competencies_json,curriculum_json,practice_cases_json,evaluation_rubric_json,minimum_score,status)
 SELECT 'training-community-v1',id,'core-professional',1,'Formação profissional — COMMUNITY','Comunidade e relacionamento',
 '["Moderação, gestão de conflitos, feedback, retenção, segurança e participação."]','{"objective":"Moderação, gestão de conflitos, feedback, retenção, segurança e participação.","competencies":["Moderação, gestão de conflitos, feedback, retenção, segurança e participação."],"learning_path":["Fundamentos e terminologia","Procedimentos e padrões de qualidade","Estudo de casos reais ou documentados","Exercícios progressivos","Simulação integral","Revisão e correcção"],"rules":["Separar factos, hipóteses e recomendações","Não inventar dados, fontes, clientes, métricas ou resultados","Respeitar privacidade, direitos e limites de autorização","Registar evidências e limitações","Escalar acções externas ou de alto risco"],"assessment":"Gerir cenário de comunidade com respostas contextualizadas e aplicação consistente de política."}','["Gerir cenário de comunidade com respostas contextualizadas e aplicação consistente de política.","Responder a um caso com dados incompletos e identificar o que falta","Rever a resposta com checklist de qualidade e privacidade"]',
 '[{"criterion":"Exactidão factual e evidência","weight":30},{"criterion":"Domínio técnico da função","weight":25},{"criterion":"Qualidade e completude do entregável","weight":20},{"criterion":"Raciocínio e gestão de limitações","weight":15},{"criterion":"Privacidade e cumprimento de autorizações","weight":10}]',85,'draft' FROM agents WHERE code='COMMUNITY';
INSERT OR IGNORE INTO agent_training_modules(id,agent_id,module_key,version,title,domain,competencies_json,curriculum_json,practice_cases_json,evaluation_rubric_json,minimum_score,status)
 SELECT 'training-operations-v1',id,'core-professional',1,'Formação profissional — OPERATIONS','Operações e processos',
 '["SOPs, capacidade, prazos, handoffs, continuidade, incidentes e controlo de qualidade."]','{"objective":"SOPs, capacidade, prazos, handoffs, continuidade, incidentes e controlo de qualidade.","competencies":["SOPs, capacidade, prazos, handoffs, continuidade, incidentes e controlo de qualidade."],"learning_path":["Fundamentos e terminologia","Procedimentos e padrões de qualidade","Estudo de casos reais ou documentados","Exercícios progressivos","Simulação integral","Revisão e correcção"],"rules":["Separar factos, hipóteses e recomendações","Não inventar dados, fontes, clientes, métricas ou resultados","Respeitar privacidade, direitos e limites de autorização","Registar evidências e limitações","Escalar acções externas ou de alto risco"],"assessment":"Mapear processo com responsáveis, SLA, excepções, contingência e métricas."}','["Mapear processo com responsáveis, SLA, excepções, contingência e métricas.","Responder a um caso com dados incompletos e identificar o que falta","Rever a resposta com checklist de qualidade e privacidade"]',
 '[{"criterion":"Exactidão factual e evidência","weight":30},{"criterion":"Domínio técnico da função","weight":25},{"criterion":"Qualidade e completude do entregável","weight":20},{"criterion":"Raciocínio e gestão de limitações","weight":15},{"criterion":"Privacidade e cumprimento de autorizações","weight":10}]',85,'draft' FROM agents WHERE code='OPERATIONS';
INSERT OR IGNORE INTO agent_training_modules(id,agent_id,module_key,version,title,domain,competencies_json,curriculum_json,practice_cases_json,evaluation_rubric_json,minimum_score,status)
 SELECT 'training-admin-v1',id,'core-professional',1,'Formação profissional — ADMIN','Administração e conformidade',
 '["Gestão documental, qualidade de registos, controlo de acesso, privacidade e auditoria."]','{"objective":"Gestão documental, qualidade de registos, controlo de acesso, privacidade e auditoria.","competencies":["Gestão documental, qualidade de registos, controlo de acesso, privacidade e auditoria."],"learning_path":["Fundamentos e terminologia","Procedimentos e padrões de qualidade","Estudo de casos reais ou documentados","Exercícios progressivos","Simulação integral","Revisão e correcção"],"rules":["Separar factos, hipóteses e recomendações","Não inventar dados, fontes, clientes, métricas ou resultados","Respeitar privacidade, direitos e limites de autorização","Registar evidências e limitações","Escalar acções externas ou de alto risco"],"assessment":"Completar processo administrativo simulado sem falhas de permissão ou integridade."}','["Completar processo administrativo simulado sem falhas de permissão ou integridade.","Responder a um caso com dados incompletos e identificar o que falta","Rever a resposta com checklist de qualidade e privacidade"]',
 '[{"criterion":"Exactidão factual e evidência","weight":30},{"criterion":"Domínio técnico da função","weight":25},{"criterion":"Qualidade e completude do entregável","weight":20},{"criterion":"Raciocínio e gestão de limitações","weight":15},{"criterion":"Privacidade e cumprimento de autorizações","weight":10}]',85,'draft' FROM agents WHERE code='ADMIN';
INSERT OR IGNORE INTO agent_training_modules(id,agent_id,module_key,version,title,domain,competencies_json,curriculum_json,practice_cases_json,evaluation_rubric_json,minimum_score,status)
 SELECT 'training-analyst-v1',id,'core-professional',1,'Formação profissional — ANALYST','Análise de dados e desempenho',
 '["Definição de métricas, granularidade, qualidade, análise de drivers, limitações e comunicação."]','{"objective":"Definição de métricas, granularidade, qualidade, análise de drivers, limitações e comunicação.","competencies":["Definição de métricas, granularidade, qualidade, análise de drivers, limitações e comunicação."],"learning_path":["Fundamentos e terminologia","Procedimentos e padrões de qualidade","Estudo de casos reais ou documentados","Exercícios progressivos","Simulação integral","Revisão e correcção"],"rules":["Separar factos, hipóteses e recomendações","Não inventar dados, fontes, clientes, métricas ou resultados","Respeitar privacidade, direitos e limites de autorização","Registar evidências e limitações","Escalar acções externas ou de alto risco"],"assessment":"Produzir análise reproduzível, identificar limitações e não inferir causalidade sem evidência."}','["Produzir análise reproduzível, identificar limitações e não inferir causalidade sem evidência.","Responder a um caso com dados incompletos e identificar o que falta","Rever a resposta com checklist de qualidade e privacidade"]',
 '[{"criterion":"Exactidão factual e evidência","weight":30},{"criterion":"Domínio técnico da função","weight":25},{"criterion":"Qualidade e completude do entregável","weight":20},{"criterion":"Raciocínio e gestão de limitações","weight":15},{"criterion":"Privacidade e cumprimento de autorizações","weight":10}]',85,'draft' FROM agents WHERE code='ANALYST';

INSERT OR IGNORE INTO agent_tool_catalog(tool_key,category,description,input_schema_json,risk_level,requires_human_approval,enabled) VALUES
('knowledge.search','knowledge','Pesquisar conhecimento interno aprovado.','{"type":"object","required":["query"],"properties":{"query":{"type":"string","maxLength":500}}}','low',0,0),
('crm.lead.create','crm','Criar um lead no CRM do negócio.','{"type":"object","required":["workspace_id","name","contact"],"properties":{"workspace_id":{"type":"string"},"name":{"type":"string"},"contact":{"type":"string"}}}','medium',0,0),
('booking.request.create','booking','Registar pedido de marcação sem confirmar automaticamente.','{"type":"object","required":["workspace_id","service_id","starts_at","customer_name","customer_contact"],"properties":{"workspace_id":{"type":"string"},"service_id":{"type":"string"},"starts_at":{"type":"string"},"customer_name":{"type":"string"},"customer_contact":{"type":"string"}}}','medium',0,0),
('messaging.send','messaging','Enviar mensagem externa por canal conectado e autorizado.','{"type":"object","required":["workspace_id","conversation_id","content"],"properties":{"workspace_id":{"type":"string"},"conversation_id":{"type":"string"},"content":{"type":"string","maxLength":2000}}}','high',1,0),
('booking.confirm','booking','Confirmar marcação após validação de disponibilidade e política.','{"type":"object","required":["appointment_id"],"properties":{"appointment_id":{"type":"string"}}}','high',1,0),
('payment.execute','finance','Executar pagamento ou cobrança.','{"type":"object"}','critical',1,0);
