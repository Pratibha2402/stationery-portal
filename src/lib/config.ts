function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const config = {
  autoApproveFromGrade: () => process.env.AUTO_APPROVE_FROM_GRADE ?? 'F',
  /** An officer of this grade or above can approve for their own department, and in the controlling-officer chain. */
  hodMinGrade: () => process.env.HOD_MIN_GRADE ?? 'F',
  /** The controlling-officer chain is followed upwards until an officer of this grade is reached. */
  hierarchyMaxGrade: () => process.env.HIERARCHY_MAX_GRADE ?? 'H',
  /** roleName in your existing Role table that marks a stationery admin */
  adminRole: () => (process.env.STN_ADMIN_ROLE ?? 'STN_ADMIN').toUpperCase(),
  signInUrl: () => req('CENTRAL_SIGNIN_URL'),
  appBaseUrl: () => (process.env.APP_BASE_URL ?? '').replace(/\/$/, ''),
  uploadDir: () => req('UPLOAD_DIR'),
};
