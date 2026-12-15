import { Op } from 'sequelize';
import UploadWizard from '@/components/upload/UploadWizard';
import { requireUserPage } from '@/lib/auth';
import { BulkUpload, EmployeeMaster } from '@/models';
import { checkFileAction, importAction } from './actions';

export const instant = false;

export default async function UploadPage() {
  await requireUserPage('ADMIN');
  const ups = await BulkUpload.findAll({ order: [['uploadId', 'DESC']], limit: 15 });
  const ids = [...new Set(ups.map((u) => u.uploadedBy))];
  const emps = ids.length ? await EmployeeMaster.findAll({ where: { empNo: { [Op.in]: ids } }, attributes: ['empNo', 'name'] }) : [];
  const names = new Map(emps.map((e) => [e.empNo, e.name ?? String(e.empNo)]));
  const recent = ups.map((u) => ({
    id: u.uploadId, file: u.fileName, by: names.get(u.uploadedBy) ?? String(u.uploadedBy), at: u.uploadedAt ? new Date(u.uploadedAt).toISOString() : null,
    total: u.totalRows, status: u.status, failed: u.failedRows,
  }));
  return <UploadWizard recent={recent} check={checkFileAction} run={importAction} />;
}
