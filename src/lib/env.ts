/**
 * Module 10: check the environment once at start-up and print clear warnings.
 * It never prints a secret value, only the NAME of a variable that is missing or unsafe.
 */
export function checkEnv(): { errors: string[]; warnings: string[] } {
  const e = process.env; const errors: string[] = []; const warnings: string[] = [];
  const prod = e.NODE_ENV === 'production';
  for (const k of ['CENTERAL_AUTH_URL', 'CENTRAL_SIGNIN_URL', 'UPLOAD_DIR']) if (!e[k]) errors.push(`${k} is not set`);
  if (!(e.DB_USER ?? e.ORACLE_USER) || !(e.DB_PASSWORD ?? e.ORACLE_PASSWORD) || !(e.DB_CONNECT ?? e.ORACLE_CONNECTION_STRING)) errors.push('Oracle connection variables are not set');
  if (e.NODE_TLS_REJECT_UNAUTHORIZED === '0') (prod ? errors : warnings).push('NODE_TLS_REJECT_UNAUTHORIZED=0 switches off certificate checking for EVERY outgoing HTTPS call. Use NODE_EXTRA_CA_CERTS with your internal CA instead.');
  if (prod && e.LOCALHOST_IP) warnings.push('LOCALHOST_IP is set. It is meant for development only.');
  if (!e.APP_BASE_URL) warnings.push('APP_BASE_URL is not set, so e-mails will have no link back to the portal.');
  if (!e.SMTP_HOST) warnings.push('SMTP_HOST is not set, so e-mails stay Pending in the Email log.');
  if (e.MAIL_FLUSH_KEY && e.MAIL_FLUSH_KEY.length < 16) warnings.push('MAIL_FLUSH_KEY is shorter than 16 characters, so /api/mail/* stays disabled.');
  if (prod && !e.ALLOWED_ORIGINS) warnings.push('ALLOWED_ORIGINS is not set. Set it to your portal host(s) so form posts from other sites are refused.');
  return { errors, warnings };
}
