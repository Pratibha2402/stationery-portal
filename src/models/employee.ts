import { DataTypes, Model, type InferAttributes } from 'sequelize';
import { sequelize } from '@/lib/db';

/**
 * READ-ONLY view of your existing employee master (separate from your own Employee model).
 * Only the columns this portal needs are mapped; the table is never written by the app.
 * Types follow your sample file (EMPNO and CONTROLLING_OFFICER are numeric).
 */
export class EmployeeMaster extends Model<InferAttributes<EmployeeMaster>> {
  declare empNo: number;
  declare username: string | number | null; // must match the central-session username
  declare name: string | null;
  declare desig: string | null;
  declare dept: string | null;
  declare deptCd: string | null;
  declare departmentCodeUnique: string | null; // used by get-session.ts for department roles
  declare grade: string | null;
  declare email: string | null;
  declare controllingOfficer: number | null; // treated as the HOD, see GUIDE.md
  declare rndStatus: string | null;          // 'ACTIVE' / 'INACTIVE'
  declare isEmployee: number | null;         // 1 = officer who is an employee
}

EmployeeMaster.init(
  {
    empNo: { type: DataTypes.INTEGER, primaryKey: true, field: 'EMPNO' },
    username: { type: DataTypes.STRING, field: 'USERNAME' },
    name: { type: DataTypes.STRING, field: 'NAME' },
    desig: { type: DataTypes.STRING, field: 'DESIG' },
    dept: { type: DataTypes.STRING, field: 'DEPT' },
    deptCd: { type: DataTypes.STRING, field: 'DEPT_CD' },
    departmentCodeUnique: { type: DataTypes.STRING, field: 'DEPT_CD_UNIQUE' },
    grade: { type: DataTypes.STRING, field: 'GRADE' },
    email: { type: DataTypes.STRING, field: 'EMAILID' },
    controllingOfficer: { type: DataTypes.INTEGER, field: 'CONTROLLING_OFFICER' },
    rndStatus: { type: DataTypes.STRING, field: 'RND_STATUS' },
    isEmployee: { type: DataTypes.INTEGER, field: 'IS_EMPLOYEE' },
  },
  {
    sequelize,
    modelName: 'StnEmployeeMaster', // distinct name so it never replaces your own Employee model
    tableName: 'M_EMPLOYEE_ALL',
    // schema: process.env.EMPLOYEE_SCHEMA || undefined,   // uncomment if it lives in another schema
    timestamps: false,
    freezeTableName: true,
    hooks: {
      beforeSave: () => { throw new Error('M_EMPLOYEE_ALL is read-only'); },
      beforeDestroy: () => { throw new Error('M_EMPLOYEE_ALL is read-only'); },
    },
  },
);

/** An officer may use the portal only if IS_EMPLOYEE = 1 and RND_STATUS = 'ACTIVE'. */
export const isPortalEligible = (e: EmployeeMaster) =>
  e.isEmployee === 1 && (e.rndStatus ?? '').toUpperCase() === 'ACTIVE';
