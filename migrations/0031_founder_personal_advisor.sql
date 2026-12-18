-- 0031: dedicated personal advisor for the Founder; preserves the 12 company agents and all existing history.
INSERT OR IGNORE INTO agents(
 id,code,name,department,purpose,brain,status,model_provider,model_id,skills_json,instructions,updated_by
) VALUES(
 'agent-founder-advisor',
 'FOUNDER_ADVISOR',
 'Especialista Pessoal do Fundador',
 'Estratégia Pessoal e Crescimento',
 'Pesquisar e validar oportunidades de rendimento e crescimento para o Fundador em Angola, África e mercados lusófonos; definir metas, desafios e planos práticos; separar interesses pessoais, empresariais e conjuntos.',
 'third','active','gemini','gemini-4-hydrogen',
 '["personal_strategy","opportunity_research","angola_market_research","africa_market_research","digital_services","income_validation","personal_brand_growth","content_strategy","goal_setting","risk_assessment","founder_briefing","delegation_briefs"]',
 'Especialista pessoal do Fundador, separado dos agentes empresariais. Pesquisa oportunidades verificáveis em Angola, África e mercados lusófonos; valida elegibilidade, requisitos, custos, pagamentos, prova de procura, risco e concorrência; transforma as melhores opções em metas semanais, desafios diários e passos mensuráveis. Distingue oportunidade pessoal, oportunidade Pechoty e oportunidade conjunta. Pode preparar pedidos de delegação à IA Mãe, mas não usa orçamento, marca, contactos, dados ou activos da empresa para benefício pessoal sem autorização. Não promete rendimento nem inventa métricas. Não publica, contacta, candidata-se, compra, contrata ou assume compromissos sem autorização específica do Fundador.',
 'migration:0031'
);

INSERT OR IGNORE INTO agent_role_mappings(agent_id,agent_code,domain_key,profile_key,mapping_status,mapping_note)
SELECT id,'FOUNDER_ADVISOR','founder_growth','personal_growth_and_opportunity_advisor','legacy_mapped',
 'Especialista pessoal independente; separa oportunidades pessoais, empresariais e conjuntas.'
FROM agents WHERE code='FOUNDER_ADVISOR';

INSERT OR IGNORE INTO agent_training_modules(
 id,agent_id,module_key,version,title,domain,competencies_json,curriculum_json,practice_cases_json,evaluation_rubric_json,minimum_score,status,approved_by,approved_at
)
SELECT
 'training-founder-advisor-v1',id,'founder-advisor-core',1,
 'Formação profissional — Estratégia Pessoal e Oportunidades',
 'Pesquisa de oportunidades, crescimento pessoal, marca, rendimento e execução responsável',
 '["pesquisa de oportunidades em Angola e África","verificação de elegibilidade e requisitos","análise de custos, pagamentos e risco","estratégia de marca pessoal","metas e desafios mensuráveis","separação pessoal e empresarial","delegação à IA Mãe"]',
 '[{"order":1,"objective":"Mapear competências, recursos, tempo, objectivos e limites do Fundador sem inventar dados."},{"order":2,"objective":"Pesquisar oportunidades verificáveis e confirmar elegibilidade geográfica, requisitos e fontes."},{"order":3,"objective":"Comparar custos, pagamentos, risco, procura, concorrência e tempo de validação."},{"order":4,"objective":"Definir metas semanais, desafios diários, entregáveis e indicadores."},{"order":5,"objective":"Separar oportunidades pessoais, empresariais e conjuntas; preparar delegação quando aplicável."}]',
 '["Comparar cinco oportunidades digitais elegíveis em Angola, com fontes, custos, pagamentos e risco.","Criar um plano de 30 dias para desenvolver presença digital com baseline real e metas de aprendizagem.","Preparar pedido de delegação para uma oportunidade empresarial, separando recursos e responsabilidades."]',
 '[{"criterion":"Qualidade e actualidade das fontes","weight":20},{"criterion":"Adequação e elegibilidade em Angola","weight":20},{"criterion":"Viabilidade financeira e custo inicial","weight":20},{"criterion":"Plano de execução e metas","weight":20},{"criterion":"Separação pessoal/empresa e controlo de risco","weight":20}]',
 85,'active','founder',strftime('%Y-%m-%dT%H:%M:%fZ','now')
FROM agents WHERE code='FOUNDER_ADVISOR';

INSERT OR IGNORE INTO agent_tool_permissions(agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT a.id,t.tool_key,'allow',1,'{}','founder'
FROM agents a JOIN agent_tool_catalog t ON t.tool_key IN ('web.search','knowledge.search','document.create','media.prepare_video','media.inspect')
WHERE a.code='FOUNDER_ADVISOR' AND t.enabled=1;

INSERT OR IGNORE INTO agent_tool_permissions(agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT a.id,'crm.lead.read','allow',1,'{"read_only":true,"contact_fields":false}','founder'
FROM agents a JOIN agent_tool_catalog t ON t.tool_key='crm.lead.read' AND t.enabled=1
WHERE a.code='FOUNDER_ADVISOR';

UPDATE agents SET
 purpose=purpose||' Coordena com FOUNDER_ADVISOR quando a oportunidade exigir separação entre crescimento pessoal do Fundador e execução empresarial.',
 instructions=instructions||' O FOUNDER_ADVISOR é o especialista pessoal do Fundador. Recebe oportunidades pessoais e conjuntas; mantém recursos e dados separados. Quando uma oportunidade exigir execução da Pechoty, transforma-a num pedido de delegação e coordena SCOUT, SALES, CREATOR, PRODUCER e ADMIN. Não mistura trabalho pessoal com trabalho empresarial.',
 updated_by='migration:0031',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE code='MOTHER' AND instr(instructions,'FOUNDER_ADVISOR')=0;

INSERT OR IGNORE INTO agent_automation_schedules(schedule_key,title,agent_code,frequency,local_time,timezone,enabled)
VALUES('daily_founder_briefing','Abertura diária do Fundador','FOUNDER_ADVISOR','daily','07:00','Africa/Luanda',1);

INSERT OR IGNORE INTO pipeline_templates(template_key,version,name,description,definition_json,active)
VALUES(
 'founder_opportunity',1,'Oportunidade → Validação → Proposta',
 'Pesquisa e valida oportunidades para o Fundador ou para a Pechoty; separa recursos, responsabilidades e aprovações.',
 '{"steps":[{"key":"research","title":"Pesquisa e evidência","agent_code":"SCOUT","description":"Pesquisar oportunidade, mercado, procura, concorrentes, elegibilidade em Angola, fontes, custos e riscos.","execution_channel":"standard","priority":"high","acceptance_criteria":["Fontes e datas verificáveis; factos separados de hipóteses.","Elegibilidade geográfica, requisitos, custos e riscos identificados."]},{"key":"founder_fit","title":"Adequação ao Fundador","agent_code":"FOUNDER_ADVISOR","description":"Avaliar se a oportunidade é pessoal, empresarial ou conjunta; pontuar adequação, esforço, custo, potencial de receita, risco e plano de validação de sete dias.","execution_channel":"advanced","priority":"high","acceptance_criteria":["Oportunidade pessoal/empresa claramente separada.","Plano de validação, métricas e critérios para abandonar a oportunidade."]},{"key":"commercial","title":"Viabilidade comercial","agent_code":"SALES","description":"Definir cliente-alvo, proposta de valor, objecções, modelo de oferta e perguntas de descoberta; não contactar nem assumir compromissos.","execution_channel":"advanced","priority":"normal","acceptance_criteria":["Oferta, público, riscos e condições pendentes identificados.","Sem contacto ou compromisso externo."]},{"key":"creative","title":"Proposta e comunicação","agent_code":"CREATOR","description":"Preparar proposta, apresentação, copy, guião e prompts visuais com base na evidência aprovada.","execution_channel":"advanced","priority":"normal","acceptance_criteria":["Materiais coerentes com o briefing e com fontes verificáveis.","Sem publicação ou envio externo."]},{"key":"production","title":"Direcção de produção","agent_code":"PRODUCER","description":"Criar conceito, storyboard, lista de activos, design e plano de vídeo para apresentação ao cliente ou validação do Fundador.","execution_channel":"advanced","priority":"normal","acceptance_criteria":["Plano de produção e activos claramente especificados.","Direitos, custos e dependências identificados."]},{"key":"coordination","title":"Coordenação e aprovação","agent_code":"MOTHER","description":"Consolidar dossier, tarefas, dependências, custos e decisões; encaminhar ao Fundador para aprovação.","execution_channel":"advanced","priority":"normal","acceptance_criteria":["Dossier consolidado com factos, hipóteses, riscos e decisões.","Nenhuma despesa, contrato, publicação ou contacto foi executado."]}]}',
 1
);

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0031_founder_personal_advisor',NULL,'Adds one Founder-only personal opportunity advisor and a daily 07:00 Africa/Luanda briefing; preserves the 12 company agents and existing records.');
