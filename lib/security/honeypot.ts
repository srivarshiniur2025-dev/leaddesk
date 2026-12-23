/** Must match the hidden input's name in the enquiry form. */
export const HONEYPOT_FIELD = "website";

/**
 * True when a request body has a value in the honeypot field.
 * People never see the field, so any value at all (including whitespace or a
 * non-string) means the form was filled in by a bot. An absent field passes.
 */
export function isHoneypotTriggered(body: unknown): boolean {
  if (typeof body !== "object" || body === null || !(HONEYPOT_FIELD in body)) {
    return false;
  }

  const value: unknown = (body as Record<string, unknown>)[HONEYPOT_FIELD];

  if (value === undefined || value === null) {
    return false;
  }

  return typeof value !== "string" || value.length > 0;
}
