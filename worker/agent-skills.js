import { GENERATED_AGENT_SKILLS } from "./generated-agent-skills.js";

const byAgent = new Map();
for (const skill of GENERATED_AGENT_SKILLS) {
  for (const code of skill.agent_codes) {
    const key = String(code).toUpperCase();
    const current = byAgent.get(key) || [];
    current.push(skill);
    byAgent.set(key, current);
  }
}

function metadata(skill) {
  return {
    id: skill.id,
    title: skill.title,
    description: skill.description,
    source_path: skill.source_path,
    version: skill.version,
    sha256: skill.sha256
  };
}

export function discoverAgentSkills(agentCode) {
  return (byAgent.get(String(agentCode || "").toUpperCase()) || []).map(metadata);
}

export function loadAgentSkills(agentCode) {
  return (byAgent.get(String(agentCode || "").toUpperCase()) || []).map(skill => ({
    ...metadata(skill),
    content: skill.content
  }));
}

export function getAgentSkillCatalogStatus(activeAgentCodes = []) {
  const mappedAgentCodes = [...byAgent.keys()].sort();
  const active = [...new Set((Array.isArray(activeAgentCodes) ? activeAgentCodes : [])
    .map(code => String(code || "").toUpperCase()).filter(Boolean))].sort();
  const unmapped = active.filter(code => !byAgent.has(code));
  return {
    source: "bundled_approved_markdown",
    available_skill_count: GENERATED_AGENT_SKILLS.length,
    mapped_agent_count: mappedAgentCodes.length,
    mapped_agent_codes: mappedAgentCodes,
    unmapped_agent_codes: unmapped,
    skills: GENERATED_AGENT_SKILLS.map(metadata)
  };
}
