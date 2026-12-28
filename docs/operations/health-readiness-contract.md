# Worker health and feature-readiness contract

GET /health distinguishes the Worker/D1 core from optional capabilities.

- status=ok: core checks pass and no optional feature blocker is present.
- status=partial: core checks pass, but one or more optional capabilities are blocked or restricted. HTTP remains 200 so basic liveness monitoring does not confuse a feature gate with a process outage.
- status=degraded: a required core check failed. HTTP is 503.
- status=unavailable: the health check itself could not complete. HTTP is 503.

core_status, feature_status, feature_blockers, and the small capabilities map explain the distinction without exposing secrets, raw provider errors, database rows, or internal migration details.

A configured storage provider with unverified account-wide version inventory is reported as configured_read_only, not ready. This is intentional: configuration does not prove that new writes are permitted.
