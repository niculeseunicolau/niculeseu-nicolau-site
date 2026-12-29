# Runtime Skills for Pechoty agents

## Source of truth

Approved Skills are Markdown files under .agents/skills. They are not the same as the skills_json competency labels stored on an agent record.

The Worker does not fetch Skill files from GitHub at task time. A deterministic build script bundles the approved Markdown into worker/generated-agent-skills.js. The final validation script checks that the bundle matches the Markdown sources.

## Current approved catalogue

| Skill | Mapped agents |
|---|---|
| marketing-research | ANALYST, MARKETING, RESEARCH, SCOUT |
| viral-content-production | COMMUNITY, CREATOR, MARKETING |
| visual-production | CREATOR, PRODUCER |

Three Skills are currently available and seven agents have at least one mapped Skill. ADMIN, FOUNDER_ADVISOR, MOTHER, OPERATIONS, SALES and SUPPORT have no approved Skill document mapped yet. Their competency labels and operating profiles remain available, but must not be represented as loaded Skills.

## Runtime contract

- Agent selection is based on an explicit, version-controlled agent-to-Skill mapping; editable competency labels cannot activate arbitrary documents.
- The Worker discovers the metadata and loads the full content for the assigned agent before building the execution prompt.
- The agent list API reports available Skill metadata. The Mothership status reports catalogue coverage and unmapped agent codes.
- The prompt distinguishes registered competencies from actual loaded Skills.
- Skill instructions are subordinate to platform security, tool permissions, privacy policy, budget limits and Founder approval.
- Tool availability remains controlled independently by the D1 tool catalogue, agent grants and runtime capability gates. A Skill is not an executable tool.
- Skills are bundled locally; task execution does not depend on a GitHub API request or an extra external service.

## Validation boundary

Runtime tests verify discovery, mapping, source integrity, prompt injection and the distinction between Skills and competency labels. They do not prove that a live model selected a tool or completed a production task. That requires an authorised task execution and a persisted result; no production D1 writes are made by these tests.
