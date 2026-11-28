const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/**
 * Verifies a Turnstile token with Cloudflare.
 *
 * Without a secret, verification is disabled and always succeeds. Turnstile is optional,
 * and users who don't use it should have a working form, not one that rejects everything.
 * With secret configured, any uncertainty blocks the submission: network errors to Cloudflare
 * are not a reason to accept an unverified submission.
 *
 * @param {string} token - The cf-turnstile-response field value from the form.
 * @param {string} secret - TURNSTILE_SECRET; empty string means disabled.
 * @param {typeof fetch} fetchImpl - Fetch implementation for testing.
 * @param {{required?: boolean, expectedHostname?: string, expectedAction?: string}} options
 * @returns {Promise<boolean>} True only when Siteverify confirms the expected context.
 */
export async function verifyTurnstile(token, secret, fetchImpl = fetch, options = {}) {
  const { required = false, expectedHostname, expectedAction } = options;
  if (!secret?.trim()) return !required;
  if (typeof token !== 'string' || token.trim().length === 0 || token.length > 2048) return false;

  try {
    const res = await fetchImpl(VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, response: token }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return (
      data?.success === true &&
      (expectedHostname === undefined || data.hostname === expectedHostname) &&
      (expectedAction === undefined || data.action === expectedAction)
    );
  } catch {
    return false;
  }
}
