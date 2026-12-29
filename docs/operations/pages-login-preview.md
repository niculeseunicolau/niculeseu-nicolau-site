# Pages login preview validation

The login preview is intended for visual and navigation review only.

- `/` is the public Pechoty landing page.
- `/login` redirects to the existing private workspace entry at `/admin`.
- A non-production Pages branch must not authenticate against the production Worker or production D1.
- Until a dedicated preview Worker service binding and isolated preview data store exist, API calls from the preview are expected to fail closed. Do not enter real founder credentials or recovery codes in a preview deployment.
- Validate layout, keyboard focus, responsive breakpoints, static redirects and public content only.
- Production login and authenticated workflows must be tested only on the approved production origin with the actual MFA process.
