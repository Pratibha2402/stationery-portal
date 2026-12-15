import { DataTypes, Model, type InferAttributes, type InferCreationAttributes, type CreationOptional } from 'sequelize';
import { sequelize } from '@/lib/db';

const base = { sequelize, timestamps: false, freezeTableName: true } as const;

export type RequestStatus =
  | 'PENDING_HOD' | 'PENDING_ADMIN' | 'ISSUED' | 'REJECTED_HOD' | 'REJECTED_ADMIN' | 'CANCELLED';

export class StationeryRequest extends Model<InferAttributes<StationeryRequest>, InferCreationAttributes<StationeryRequest>> {
  declare requestId: CreationOptional<number>;
  declare requestNo: string;
  declare requesterEmpNo: number;
  declare hodEmpNo: number | null;
  declare isAutoApproved: CreationOptional<number>;
  declare status: RequestStatus;
  declare purpose: string | null;
  declare hodActionAt: Date | null;
  declare adminEmpNo: number | null;
  declare adminActionAt: Date | null;
  declare closeReason: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
StationeryRequest.init(
  { requestId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, field: 'REQUEST_ID' },
    requestNo: { type: DataTypes.STRING, allowNull: false, unique: true, field: 'REQUEST_NO' },
    requesterEmpNo: { type: DataTypes.INTEGER, allowNull: false, field: 'REQUESTER_EMPNO' },
    hodEmpNo: { type: DataTypes.INTEGER, field: 'HOD_EMPNO' },
    isAutoApproved: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'IS_AUTO_APPROVED' },
    status: { type: DataTypes.STRING, allowNull: false, field: 'STATUS' },
    purpose: { type: DataTypes.STRING, field: 'PURPOSE' },
    hodActionAt: { type: DataTypes.DATE, field: 'HOD_ACTION_AT' },
    adminEmpNo: { type: DataTypes.INTEGER, field: 'ADMIN_EMPNO' },
    adminActionAt: { type: DataTypes.DATE, field: 'ADMIN_ACTION_AT' },
    closeReason: { type: DataTypes.STRING, field: 'CLOSE_REASON' },
    createdAt: { type: DataTypes.DATE, field: 'CREATED_AT' },
    updatedAt: { type: DataTypes.DATE, field: 'UPDATED_AT' } },
  { ...base, tableName: 'STATIONERY_REQUEST' },
);

export class StationeryRequestItem extends Model<InferAttributes<StationeryRequestItem>, InferCreationAttributes<StationeryRequestItem>> {
  declare requestItemId: CreationOptional<number>;
  declare requestId: number;
  declare itemId: number;
  declare requestedQty: number;
  declare approvedQty: number | null;
  declare remarks: string | null;
}
StationeryRequestItem.init(
  { requestItemId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, field: 'REQUEST_ITEM_ID' },
    requestId: { type: DataTypes.INTEGER, allowNull: false, field: 'REQUEST_ID' },
    itemId: { type: DataTypes.INTEGER, allowNull: false, field: 'ITEM_ID' },
    requestedQty: { type: DataTypes.INTEGER, allowNull: false, field: 'REQUESTED_QTY' },
    approvedQty: { type: DataTypes.INTEGER, field: 'APPROVED_QTY' },
    remarks: { type: DataTypes.STRING, field: 'REMARKS' } },
  { ...base, tableName: 'STATIONERY_REQUEST_ITEM' },
);

export type HistoryAction =
  | 'SUBMIT' | 'AUTO_APPROVE' | 'HOD_APPROVE' | 'HOD_REJECT' | 'ADMIN_ISSUE' | 'ADMIN_REJECT' | 'CANCEL'
  | 'ADMIN_HOD_APPROVE' | 'ADMIN_HOD_REJECT' | 'ADMIN_CANCEL' | 'APPROVER_ADDED';

export class RequestHistory extends Model<InferAttributes<RequestHistory>, InferCreationAttributes<RequestHistory>> {
  declare historyId: CreationOptional<number>;
  declare requestId: number;
  declare action: HistoryAction;
  declare fromStatus: string | null;
  declare toStatus: string;
  declare actionBy: number;
  declare remarks: string | null;
  declare actionAt: CreationOptional<Date>;
}
RequestHistory.init(
  { historyId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, field: 'HISTORY_ID' },
    requestId: { type: DataTypes.INTEGER, allowNull: false, field: 'REQUEST_ID' },
    action: { type: DataTypes.STRING, allowNull: false, field: 'ACTION' },
    fromStatus: { type: DataTypes.STRING, field: 'FROM_STATUS' },
    toStatus: { type: DataTypes.STRING, allowNull: false, field: 'TO_STATUS' },
    actionBy: { type: DataTypes.INTEGER, allowNull: false, field: 'ACTION_BY' },
    remarks: { type: DataTypes.STRING, field: 'REMARKS' },
    actionAt: { type: DataTypes.DATE, field: 'ACTION_AT' } },
  { ...base, tableName: 'REQUEST_HISTORY' },
);

export class DeptApprover extends Model<InferAttributes<DeptApprover>, InferCreationAttributes<DeptApprover>> {
  declare approverId: CreationOptional<number>;
  declare deptCdUnique: string;
  declare empNo: number;
  declare isActive: CreationOptional<number>;
  declare remarks: string;
  declare addedBy: number;
  declare addedAt: CreationOptional<Date>;
  declare removedBy: number | null;
  declare removedAt: Date | null;
}
DeptApprover.init(
  { approverId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, field: 'APPROVER_ID' },
    deptCdUnique: { type: DataTypes.STRING, allowNull: false, field: 'DEPT_CD_UNIQUE' },
    empNo: { type: DataTypes.INTEGER, allowNull: false, field: 'EMPNO' },
    isActive: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, field: 'IS_ACTIVE' },
    remarks: { type: DataTypes.STRING, allowNull: false, field: 'REMARKS' },
    addedBy: { type: DataTypes.INTEGER, allowNull: false, field: 'ADDED_BY' },
    addedAt: { type: DataTypes.DATE, field: 'ADDED_AT' },
    removedBy: { type: DataTypes.INTEGER, field: 'REMOVED_BY' },
    removedAt: { type: DataTypes.DATE, field: 'REMOVED_AT' } },
  { ...base, tableName: 'DEPT_APPROVER' },
);

export type ApproverSource = 'DEPT' | 'HIERARCHY' | 'TABLE';
export class RequestApprover extends Model<InferAttributes<RequestApprover>, InferCreationAttributes<RequestApprover>> {
  declare requestId: number;
  declare empNo: number;
  declare source: ApproverSource;
  declare addedAt: CreationOptional<Date>;
}
RequestApprover.init(
  { requestId: { type: DataTypes.INTEGER, primaryKey: true, field: 'REQUEST_ID' },
    empNo: { type: DataTypes.INTEGER, primaryKey: true, field: 'EMPNO' },
    source: { type: DataTypes.STRING, allowNull: false, field: 'SOURCE' },
    addedAt: { type: DataTypes.DATE, field: 'ADDED_AT' } },
  { ...base, tableName: 'REQUEST_APPROVER' },
);
