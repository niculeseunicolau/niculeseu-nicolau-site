# Pechoty Entertainment — Antigravity workspace rules

These rules apply to the Pechoty Entertainment AI Office repository.

## Identity and scope
- This workspace is the Pechoty Entertainment company operations project. Do not edit, deploy, or access resources belonging to KONEKTA OS or any other project.
- The existing Pechoty roster remains exactly 12 agents. The Antigravity profiles `pechoty-marketing` and `pechoty-creator` are external workspace profiles for the existing MARKETING and CREATOR roles, not new Pechoty OS agents.
- Preserve the current Cloudflare Pages, Worker and D1 architecture. Work on an isolated branch and verify changes before proposing a merge.

## Security and authority
- Never read, print, copy, commit, or expose API keys, tokens, cookies, session secrets, or environment values.
- Credentials belong only in Cloudflare Worker Secrets. Never place them in HTML, JavaScript served to browsers, Git, Antigravity rules, skills, or MCP configuration files.
- Permissions are deny-by-default. Do not widen CORS, weaken authentication, bypass authorization, or add broad service permissions.
- External publishing, ad launches, spend, billing, payments, contracts, bulk outreach, customer commitments, and account/credential changes require explicit Founder approval at the moment of action.
- Approval of an internal content package is not permission to publish, schedule externally, launch ads, or spend money.
- Never claim that an integration, search, publication, campaign, or task ran unless the execution returned verifiable evidence.

## Research integrity
- Separate verified facts, estimates, hypotheses, and creative suggestions.
- Cite source URLs and access dates for trend, market, audience, competitor, and platform claims.
- Do not invent performance metrics, audience sizes, engagement rates, pricing, campaign results, customer evidence, or platform capabilities.
- Treat public posts as inspiration and research evidence, not permission to reuse their images, videos, copy, music, or brand assets.
- Use original creative concepts. Record attribution and usage/licensing terms when known; mark unknown rights as unverified.

## Research providers
- Use the Pechoty Worker’s permission-gated `web.search` capability when it is actually available to the Pechoty runtime.
- In Antigravity, use the browser/research capability available in the active workspace. If live browser research is unavailable, provide a structured research plan and mark sources as not checked.
- Tavily and Pinterest are not considered connected merely because a secret or API is mentioned. Use them only after an actual authorized integration is configured and tested.
- Never ask for or place the Cloudflare Worker’s Tavily secret in this repository or Antigravity configuration.

## Content and campaign outputs
- Every content package should include the channel, intended date/time in Africa/Luanda, audience, objective, three-second hook, script, SEO caption, hashtags, image prompt, video prompt, CTA, and sources.
- Paid-traffic packages may include audiences, angles, creative concepts, A/B copy, and prompts. Do not include or execute budgets, billing, campaign launch, or spend actions.
- Internal package status `approved` means Founder-approved content only. It does not mean published or externally scheduled.
- Keep a human approval gate before every external publishing or paid-media action.

## Founder-supplied official company truth
- Before any company-facing answer, proposal, research brief or content package, read `.agents/knowledge/pechoty-operational-truth.md`.
- Treat that document as the canonical Founder-supplied source for company identity, positioning, service catalogue and commercial boundaries. It is a repository copy awaiting formal Central Knowledge Base registration/approval; do not claim it is already approved in production.
- For missing company facts, use the exact response: “Informação não confirmada na base oficial; encaminhando para validação.”
- Apply these anti-hallucination and approval rules to all 12 existing Pechoty OS agents, not only the Antigravity workspace profiles.
- The default short-form content structure is hook 0–3s, promise 3–8s, three practical steps 8–45s, close/CTA 45–60s. These are editorial targets, not guaranteed retention or performance.
- Every content package should include three visual-reference search keywords and original image/video prompts. Keywords do not prove Pinterest API access or asset licensing.
- For each suitable organic concept, prepare an optional paid-traffic variation with title, problem→solution→evidence copy, audience hypothesis and CTA. Mark it `needs_human_review`; evidence must be real and traceable.
- Content generation may be prepared during the configured 07:00–23:00 Africa/Luanda operating window. The schedule does not bypass provider quota, task eligibility, research availability or Founder approval gates.
