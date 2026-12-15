/** Return type of every server action: the client shows `error` to the user. */
export type Result = { ok: true } | { ok: false; error: string };
