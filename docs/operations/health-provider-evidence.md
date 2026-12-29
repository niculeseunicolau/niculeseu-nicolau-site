# Provider readiness evidence

The public Worker `/health` endpoint separates core service health from optional feature readiness. Provider readiness must be evidence-based:

- An eligible model route or an environment variable is not proof of a successful provider call.
- The Worker reads the durable `provider_health` ledger, which is updated only after an actual provider request succeeds or fails.
- A route counts as recently verified only when `last_success_at` is within the last 24 hours and its circuit is closed. Missing, malformed, stale or open-circuit evidence fails closed.
- The capability reports `no_eligible_route`, `eligible_unverified`, `partially_verified` or `verified_recently`, plus bounded counts. It does not expose prompts, credentials or raw provider errors.
- The independent training evaluator is `ready` only when its explicit feature flag is enabled and at least two distinct provider routes have recent successful inference evidence.

This health check performs D1 reads only. It does not call providers, consume inference quota, change circuit state or write telemetry.
