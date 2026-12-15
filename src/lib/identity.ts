/**
 * Employee usernames look like "00511173" but may arrive as "511173" (number columns and some
 * services drop leading zeros). Compare and look up usernames tolerant of that.
 */
export const stripZeros = (u: string) => u.trim().replace(/^0+/, '') || '0';

/** Every spelling worth matching in APP_ROLE.ACTOR for one username. */
export function usernameVariants(username: string | number): string[] {
  const u = String(username).trim();
  return [...new Set([u, stripZeros(u), stripZeros(u).padStart(8, '0')])];
}

export const sameUser = (a: string | number, b: string | number) => stripZeros(String(a)) === stripZeros(String(b));
