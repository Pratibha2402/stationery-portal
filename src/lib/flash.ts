'use client';
// One-shot message carried across a page change (e.g. "Request submitted" shown on the request page).
const KEY = 'stn-flash';
export function setFlash(msg: string) { try { sessionStorage.setItem(KEY, msg); } catch { /* storage unavailable: no message */ } }
export function takeFlash(): string {
  try { const m = sessionStorage.getItem(KEY) ?? ''; sessionStorage.removeItem(KEY); return m; } catch { return ''; }
}
