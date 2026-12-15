import MasterManager, { type MasterRow } from '@/components/MasterManager';
import { requireUserPage } from '@/lib/auth';
import { UnitMaster } from '@/models';
import { createUnit, updateUnit } from './actions';


// Pages here depend on the signed-in user (request-time data), so they are not statically shell-able.
export const instant = false;
export default async function UnitsPage() {
  await requireUserPage('ADMIN');
  const units = await UnitMaster.findAll({ order: [['unitCode', 'ASC']] });
  const rows: MasterRow[] = units.map((u) => ({ id: u.unitId, unitCode: u.unitCode, unitName: u.unitName, isActive: u.isActive === 1 }));
  return (
    <MasterManager title="Units" noun="unit" rows={rows} create={createUnit} update={updateUnit}
      fields={[{ name: 'unitCode', label: 'Code', required: true, maxLength: 10, upper: true }, { name: 'unitName', label: 'Name', required: true, maxLength: 50 }]} />
  );
}
