/** Minimal className joiner — keeps deps light, no clsx needed. */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
