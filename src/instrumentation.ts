export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { checkEnv } = await import('./lib/env');
  const { errors, warnings } = checkEnv();
  for (const w of warnings) console.warn(`[stationery] WARNING: ${w}`);
  for (const x of errors) console.error(`[stationery] CONFIG ERROR: ${x}`);
}
