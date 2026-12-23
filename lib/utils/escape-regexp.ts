/**
 * Escapes every character with a special meaning in a regular expression, so
 * user input like "a.b" or "(" is matched literally instead of as a pattern.
 */
export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
