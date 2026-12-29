# Pages → main Worker integration

## Request path

1. The browser opens the Pages site. The root path serves the public `index.html` entry point.
2. Browser API requests reach the Pages Function at `/api/*`.
3. The Pages Function validates a supplied `Origin` against the exact origin of the current Pages deployment. This supports the canonical Pages hostname, custom domains and branch-preview hostnames without accepting a foreign origin.
4. Production (`CF_PAGES_BRANCH=main`) may use the canonical main Worker fallback. A non-production branch preview is fail-closed unless it has a `PECHOTY_COMPANY_API` service binding explicitly tagged with `PECHOTY_COMPANY_API_ENV=preview`. A preview can never silently call the production Worker.
5. The selected upstream Worker retains its own authentication, MFA, RBAC and endpoint-level authorization.

## Security boundaries

- A foreign browser origin is rejected before the upstream Worker is contacted.
- Unsafe requests without `Origin` are rejected, except the server-to-server WhatsApp webhook, which has its own verification-token/HMAC validation in the Worker.
- The Pages Function does not grant a user session or bypass Worker authorization.
- The `PECHOTY_COMPANY_API` service binding is optional in production. In previews it is mandatory and must be paired with `PECHOTY_COMPANY_API_ENV=preview`; production bindings must be paired with `PECHOTY_COMPANY_API_ENV=production`.
- Unknown Pages deployment environments fail closed; local development does not silently proxy to production.
- The public landing page remains the root document. `/admin` continues to resolve to the existing private workspace document; no dashboard or authentication data is exposed on the public landing page.

## Deployment controls

The Pages project currently has automatic production deployments enabled and preview deployments disabled. Production deploys are therefore triggered by pushes/merges to `main`; branch previews are skipped. This code change does not alter those settings, publish a deployment, or alter Worker production. Preview builds should only be enabled for approved branches after confirming a preview Worker service binding is configured. Production publication remains subject to explicit PCA authorization.
