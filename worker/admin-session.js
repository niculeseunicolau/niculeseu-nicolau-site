/**
 * A valid administrator session must be bound to a live user identity and
 * the MFA proof recorded at login. Legacy token-only sessions fail closed.
 */
export function hasVerifiedAdminSessionIdentity(row) {
  return Boolean(
    row &&
    typeof row.user_id === "string" &&
    row.user_id.trim() &&
    row.user_status === "active" &&
    Number(row.user_mfa_enabled) === 1 &&
    Number(row.mfa_verified) === 1 &&
    typeof row.session_role === "string" &&
    row.session_role === row.user_role &&
    ["founder", "operator", "auditor"].includes(row.user_role)
  );
}
