/**
 * Contact form validation rules, shared between Worker and client.
 * The `/api/contact` route is the only unauthenticated write in the system:
 * length limits prevent oversized bodies from reaching R2.
 */

export const LIMITS = { name: 100, email: 254, subject: 200, message: 5000 };

// Email validation is intentionally permissive: validating an email to spec
// is impossible in regex, and rejecting valid addresses is worse than accepting
// a fake one that won't receive a reply anyway. The real check happens when
// the email server accepts the SMTP handshake.
// Quotes and angle brackets are excluded too: the address ends up in a mailto link.
const EMAIL_RE = /^[^\s@"<>]+@[^\s@"<>]+\.[^\s@"<>]+$/;

const fail = error => ({ ok: false, error });
const OK = { ok: true };

function stringaValida(v, max) {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= max;
}

/**
 * Validates the shape and content of contact form data.
 * @param {unknown} data - The form submission to validate.
 * @returns {{ok: true} | {ok: false, error: string}} Validation result with error message if invalid.
 */
export function validateContactShape(data) {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return fail('contact: invalid shape');
  }

  for (const campo of ['name', 'message']) {
    if (!stringaValida(data[campo], LIMITS[campo])) return fail(`${campo} is missing or too long`);
  }

  if (!stringaValida(data.email, LIMITS.email) || !EMAIL_RE.test(data.email)) {
    return fail('email is missing or invalid');
  }

  if (data.subject !== undefined && !stringaValida(data.subject, LIMITS.subject)) {
    return fail('subject is invalid');
  }

  return OK;
}

/**
 * Per-field version of the same rules, for showing errors next to each field.
 * Agrees with validateContactShape: an empty result means the Worker accepts the fields.
 * @param {{name?: string, email?: string, subject?: string, message?: string}} data - The form values.
 * @returns {Record<string, 'required' | 'tooLong' | 'invalidEmail'>} The first problem of each invalid field.
 */
export function contactFieldErrors(data) {
  const errors = {};
  for (const campo of ['name', 'email', 'message']) {
    const v = data[campo] ?? '';
    if (v.trim().length === 0) errors[campo] = 'required';
    else if (v.length > LIMITS[campo]) errors[campo] = 'tooLong';
  }
  if (!errors.email && !EMAIL_RE.test(data.email)) errors.email = 'invalidEmail';
  if (data.subject !== undefined && data.subject.length > LIMITS.subject) errors.subject = 'tooLong';
  return errors;
}
