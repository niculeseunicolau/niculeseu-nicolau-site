export async function persistSocialDispatch(env, input) {
  const {
    id, packageId, idempotencyKey, payloadHash, channels, scheduledFor, createdBy
  } = input;
  const statements = [
    env.DB.prepare("INSERT INTO social_dispatch_jobs(id,editorial_package_id,provider_key,idempotency_key,payload_hash,channels_json,scheduled_for,status,created_by) VALUES(?,?,'metricool',?,?,?,?, 'awaiting_founder_authorization',?)")
      .bind(id, packageId, idempotencyKey, payloadHash, JSON.stringify(channels), scheduledFor, createdBy),
    ...channels.map(channel => env.DB.prepare("INSERT INTO social_dispatch_channels(id,job_id,channel,status,scheduled_for) VALUES(?,?,?,'awaiting_manual_handoff',?)")
      .bind(crypto.randomUUID(), id, channel, scheduledFor))
  ];

  try {
    // Cloudflare D1 batch executes the statements transactionally.
    await env.DB.batch(statements);
    return { id, status: "awaiting_founder_authorization", created: true };
  } catch (error) {
    // If another request won the unique idempotency-key race, its committed
    // job is reused. A failed D1 batch rolls back this request's whole batch.
    const raced = await env.DB.prepare(
      "SELECT id,status FROM social_dispatch_jobs WHERE idempotency_key=?"
    ).bind(idempotencyKey).first().catch(() => null);
    if (raced) return { id: raced.id, status: raced.status, created: false };
    throw error;
  }
}
