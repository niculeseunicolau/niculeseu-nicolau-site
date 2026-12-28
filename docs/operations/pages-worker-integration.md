# Pages → main Worker integration

## Request path

1. The browser opens the Pages site. The root path serves the public `index.html` entry point.
2. Browser API requests reach the Pages Function at `/api/*`.
3. The Pages Function validates a supplied `Origin` against the exact origin of the current Pages deployment. This supports the canonical Pages hostname, custom domains and branch-preview hostnames without accepting a foreign origin.
4. After the Pages origin check, the Function forwards the canonical Pages origin expected by the main API Worker. The Worker retains its own origin gate, authentication, RBAC, MFA and endpoint-level authorization.
5. Requests are routed to `niculeseu-company-api.niculeseunicolau.workers.dev`. If a `PECHOTY_COMPANY_API` service binding is configured for the Pages environment, it is used instead.

## Security boundaries

- A foreign browser origin is rejected before the upstream Worker is contacted.
- Unsafe requests without `Origin` are rejected, except the server-to-server WhatsApp webhook, which has its own verification-token/HMAC validation in the Worker.
- The Pages Function does not grant a user session or bypass Worker authorization.
- The `PECHOTY_COMPANY_API` service binding is optional. It is not considered configured merely because the code supports it.
- The public landing page remains the root document. `/admin` continues to resolve to the existing private workspace document; no dashboard or authentication data is exposed on the public landing page.

## Deployment controls

The production Pages project currently has automatic production deployments disabled. This code change does not enable them, change Pages settings, publish a deployment, or alter Worker production. After review and explicit PCA authorization, configure the Pages project to deploy `main`, verify its production environment, and perform post-deployment checks against `/`, `/admin`, `/api/auth/session`, and the main Worker health endpoint.
