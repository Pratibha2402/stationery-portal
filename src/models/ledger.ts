import { DataTypes, Model, type InferAttributes, type InferCreationAttributes, type CreationOptional } from 'sequelize';
import { sequelize } from '@/lib/db';

const base = { sequelize, timestamps: false, freezeTableName: true } as const;

export class StockLedger extends Model<InferAttributes<StockLedger>, InferCreationAttributes<StockLedger>> {
  declare ledgerId: CreationOptional<number>;
  declare itemId: number;
  declare stockBatchId: number | null;
  declare poNo: string | null;
  declare txnType: 'ADD' | 'ADJUST' | 'UPLOAD' | 'ISSUE';
  declare qtyChange: number;
  declare balanceQty: number;
  declare requestId: number | null;
  declare uploadId: number | null;
  declare auditId: number | null;
  declare remarks: string | null;
  declare createdBy: number;
  declare createdAt: CreationOptional<Date>;
}
StockLedger.init(
  { ledgerId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, field: 'LEDGER_ID' },
    itemId: { type: DataTypes.INTEGER, allowNull: false, field: 'ITEM_ID' },
    stockBatchId: { type: DataTypes.INTEGER, field: 'STOCK_BATCH_ID' },
    poNo: { type: DataTypes.STRING, field: 'PO_NO' },
    txnType: { type: DataTypes.STRING, allowNull: false, field: 'TXN_TYPE' },
    qtyChange: { type: DataTypes.INTEGER, allowNull: false, field: 'QTY_CHANGE' },
    balanceQty: { type: DataTypes.INTEGER, allowNull: false, field: 'BALANCE_QTY' },
    requestId: { type: DataTypes.INTEGER, field: 'REQUEST_ID' },
    uploadId: { type: DataTypes.INTEGER, field: 'UPLOAD_ID' },
    auditId: { type: DataTypes.INTEGER, field: 'AUDIT_ID' },
    remarks: { type: DataTypes.STRING, field: 'REMARKS' },
    createdBy: { type: DataTypes.INTEGER, allowNull: false, field: 'CREATED_BY' },
    createdAt: { type: DataTypes.DATE, field: 'CREATED_AT' } },
  { ...base, tableName: 'STOCK_LEDGER' },
);

export class EmailOutbox extends Model<InferAttributes<EmailOutbox>, InferCreationAttributes<EmailOutbox>> {
  declare emailId: CreationOptional<number>;
  declare requestId: number | null;
  declare eventType: string;
  declare toEmail: string;
  declare ccEmail: string | null;
  declare subject: string;
  declare bodyHtml: string;
  declare status: CreationOptional<'PENDING' | 'SENT' | 'FAILED'>;
  declare attempts: CreationOptional<number>;
  declare lastError: string | null;
  declare nextAttemptAt: CreationOptional<Date>;
  declare sentAt: Date | null;
  declare createdAt: CreationOptional<Date>;
}
EmailOutbox.init(
  { emailId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, field: 'EMAIL_ID' },
    requestId: { type: DataTypes.INTEGER, field: 'REQUEST_ID' },
    eventType: { type: DataTypes.STRING, allowNull: false, field: 'EVENT_TYPE' },
    toEmail: { type: DataTypes.STRING(2000), allowNull: false, field: 'TO_EMAIL' },
    ccEmail: { type: DataTypes.STRING(2000), field: 'CC_EMAIL' },
    subject: { type: DataTypes.STRING, allowNull: false, field: 'SUBJECT' },
    bodyHtml: { type: DataTypes.TEXT, allowNull: false, field: 'BODY_HTML' },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: 'PENDING', field: 'STATUS' },
    attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'ATTEMPTS' },
    lastError: { type: DataTypes.STRING, field: 'LAST_ERROR' },
    nextAttemptAt: { type: DataTypes.DATE, field: 'NEXT_ATTEMPT_AT' },
    sentAt: { type: DataTypes.DATE, field: 'SENT_AT' },
    createdAt: { type: DataTypes.DATE, field: 'CREATED_AT' } },
  { ...base, tableName: 'EMAIL_OUTBOX' },
);
