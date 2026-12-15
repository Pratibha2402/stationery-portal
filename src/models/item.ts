import { DataTypes, Model, type InferAttributes, type InferCreationAttributes, type CreationOptional } from 'sequelize';
import { sequelize } from '@/lib/db';

const flag = (field: string, dflt = 1) => ({ type: DataTypes.INTEGER, allowNull: false, defaultValue: dflt, field });
const base = { sequelize, timestamps: false, freezeTableName: true } as const;

export class ItemMaster extends Model<InferAttributes<ItemMaster>, InferCreationAttributes<ItemMaster>> {
  declare itemId: CreationOptional<number>;
  declare itemCode: string;
  declare itemName: string;
  declare description: string | null;
  declare categoryId: number | null;
  declare unitId: number;
  declare availableQty: CreationOptional<number>;
  declare reorderLevel: CreationOptional<number>;
  declare imagePath: string | null;
  declare isActive: CreationOptional<number>;
  declare isDeleted: CreationOptional<number>;
  declare createdBy: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedBy: number | null;
  declare updatedAt: Date | null;
}
ItemMaster.init(
  { itemId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, field: 'ITEM_ID' },
    itemCode: { type: DataTypes.STRING, allowNull: false, unique: true, field: 'ITEM_CODE' },
    itemName: { type: DataTypes.STRING, allowNull: false, field: 'ITEM_NAME' },
    description: { type: DataTypes.STRING, field: 'DESCRIPTION' },
    categoryId: { type: DataTypes.INTEGER, field: 'CATEGORY_ID' },
    unitId: { type: DataTypes.INTEGER, allowNull: false, field: 'UNIT_ID' },
    availableQty: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'AVAILABLE_QTY' },
    reorderLevel: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'REORDER_LEVEL' },
    imagePath: { type: DataTypes.STRING, field: 'IMAGE_PATH' },
    isActive: flag('IS_ACTIVE'),
    isDeleted: flag('IS_DELETED', 0),
    createdBy: { type: DataTypes.INTEGER, allowNull: false, field: 'CREATED_BY' },
    createdAt: { type: DataTypes.DATE, field: 'CREATED_AT' },
    updatedBy: { type: DataTypes.INTEGER, field: 'UPDATED_BY' },
    updatedAt: { type: DataTypes.DATE, field: 'UPDATED_AT' } },
  { ...base, tableName: 'ITEM_MASTER' },
);

export class ItemStockBatch extends Model<InferAttributes<ItemStockBatch>, InferCreationAttributes<ItemStockBatch>> {
  declare stockBatchId: CreationOptional<number>;
  declare itemId: number;
  declare poNo: string;
  declare receivedQty: number;
  declare remainingQty: number;
  declare receivedDate: CreationOptional<string>; // DATEONLY
  declare source: 'MANUAL' | 'UPLOAD';
  declare uploadId: number | null;
  declare remarks: string | null;
  declare createdBy: number;
  declare createdAt: CreationOptional<Date>;
}
ItemStockBatch.init(
  { stockBatchId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, field: 'STOCK_BATCH_ID' },
    itemId: { type: DataTypes.INTEGER, allowNull: false, field: 'ITEM_ID' },
    poNo: { type: DataTypes.STRING, allowNull: false, field: 'PO_NO' },
    receivedQty: { type: DataTypes.INTEGER, allowNull: false, field: 'RECEIVED_QTY' },
    remainingQty: { type: DataTypes.INTEGER, allowNull: false, field: 'REMAINING_QTY' },
    receivedDate: { type: DataTypes.DATEONLY, field: 'RECEIVED_DATE' },
    source: { type: DataTypes.STRING, allowNull: false, field: 'SOURCE' },
    uploadId: { type: DataTypes.INTEGER, field: 'UPLOAD_ID' },
    remarks: { type: DataTypes.STRING, field: 'REMARKS' },
    createdBy: { type: DataTypes.INTEGER, allowNull: false, field: 'CREATED_BY' },
    createdAt: { type: DataTypes.DATE, field: 'CREATED_AT' } },
  { ...base, tableName: 'ITEM_STOCK_BATCH' },
);

export type AuditAction = 'ITEM_ADD' | 'ITEM_UPDATE' | 'ITEM_DELETE' | 'STOCK_ADD' | 'STOCK_ADJUST' | 'BULK_UPLOAD';

export class ItemAudit extends Model<InferAttributes<ItemAudit>, InferCreationAttributes<ItemAudit>> {
  declare auditId: CreationOptional<number>;
  declare itemId: number;
  declare action: AuditAction;
  declare poNo: string | null;
  declare remarks: string;
  declare oldValues: string | null; // JSON text
  declare newValues: string | null; // JSON text
  declare uploadId: number | null;
  declare actionBy: number;
  declare actionAt: CreationOptional<Date>;
}
ItemAudit.init(
  { auditId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, field: 'AUDIT_ID' },
    itemId: { type: DataTypes.INTEGER, allowNull: false, field: 'ITEM_ID' },
    action: { type: DataTypes.STRING, allowNull: false, field: 'ACTION' },
    poNo: { type: DataTypes.STRING, field: 'PO_NO' },
    remarks: { type: DataTypes.STRING, allowNull: false, validate: { notEmpty: true }, field: 'REMARKS' },
    oldValues: { type: DataTypes.TEXT, field: 'OLD_VALUES' },
    newValues: { type: DataTypes.TEXT, field: 'NEW_VALUES' },
    uploadId: { type: DataTypes.INTEGER, field: 'UPLOAD_ID' },
    actionBy: { type: DataTypes.INTEGER, allowNull: false, field: 'ACTION_BY' },
    actionAt: { type: DataTypes.DATE, field: 'ACTION_AT' } },
  { ...base, tableName: 'ITEM_AUDIT' },
);

export class ItemAttachment extends Model<InferAttributes<ItemAttachment>, InferCreationAttributes<ItemAttachment>> {
  declare attachmentId: CreationOptional<number>;
  declare auditId: number;
  declare itemId: number;
  declare stockBatchId: number | null;
  declare uploadId: number | null;
  declare fileName: string;
  declare storedName: string;
  declare mimeType: string;
  declare fileSize: number;
  declare uploadedBy: number;
  declare uploadedAt: CreationOptional<Date>;
}
ItemAttachment.init(
  { attachmentId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, field: 'ATTACHMENT_ID' },
    auditId: { type: DataTypes.INTEGER, allowNull: false, field: 'AUDIT_ID' },
    itemId: { type: DataTypes.INTEGER, allowNull: false, field: 'ITEM_ID' },
    stockBatchId: { type: DataTypes.INTEGER, field: 'STOCK_BATCH_ID' },
    uploadId: { type: DataTypes.INTEGER, field: 'UPLOAD_ID' },
    fileName: { type: DataTypes.STRING, allowNull: false, field: 'FILE_NAME' },
    storedName: { type: DataTypes.STRING, allowNull: false, unique: true, field: 'STORED_NAME' },
    mimeType: { type: DataTypes.STRING, allowNull: false, field: 'MIME_TYPE' },
    fileSize: { type: DataTypes.INTEGER, allowNull: false, field: 'FILE_SIZE' },
    uploadedBy: { type: DataTypes.INTEGER, allowNull: false, field: 'UPLOADED_BY' },
    uploadedAt: { type: DataTypes.DATE, field: 'UPLOADED_AT' } },
  { ...base, tableName: 'ITEM_ATTACHMENT' },
);
