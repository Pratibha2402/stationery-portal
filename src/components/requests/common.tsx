import { Chip } from '@mui/material';

export const STATUS: Record<string, { text: string; color: 'default' | 'warning' | 'info' | 'success' | 'error' }> = {
  PENDING_HOD: { text: 'Pending HOD', color: 'warning' }, PENDING_ADMIN: { text: 'Pending admin', color: 'info' }, ISSUED: { text: 'Issued', color: 'success' },
  REJECTED_HOD: { text: 'Rejected by HOD', color: 'error' }, REJECTED_ADMIN: { text: 'Rejected by admin', color: 'error' }, CANCELLED: { text: 'Cancelled', color: 'default' },
};
export const StatusChip = ({ status }: { status: string }) => {
  const s = STATUS[status] ?? { text: status, color: 'default' as const };
  return <Chip size="small" label={s.text} color={s.color} variant="outlined" />;
};
export const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '');
