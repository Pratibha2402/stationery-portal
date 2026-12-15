import { DataTypes, Model, type InferAttributes, type InferCreationAttributes, type CreationOptional } from 'sequelize';
import { sequelize } from '@/lib/db';

const base = { sequelize, timestamps: false, freezeTableName: true } as const;

export class BulkUpload extends Model<InferAttributes<BulkUpload>, InferCreationAttributes<BulkUpload>> {
  declare uploadId: CreationOptional<number>;
  declare fileName: string;
  declare defaultPoNo: string | null;
  declare storedName: string | null;
  declare remarks: string;
  declare totalRows: CreationOptional<number>;
  declare successRows: CreationOptional<number>;
  declare failedRows: CreationOptional<number>;
  declare status: 'VALIDATED' | 'COMMITTED' | 'FAILED';
  declare validRows: string | null; // JSON text
  declare uploadedBy: number;
  declare uploadedAt: CreationOptional<Date>;
}
BulkUpload.init(
  { uploadId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, field: 'UPLOAD_ID' },
    fileName: { type: DataTypes.STRING, allowNull: false, field: 'FILE_NAME' },
    defaultPoNo: { type: DataTypes.STRING, field: 'DEFAULT_PO_NO' },
    storedName: { type: DataTypes.STRING, field: 'STORED_NAME' },
    remarks: { type: DataTypes.STRING, allowNull: false, validate: { notEmpty: true }, field: 'REMARKS' },
    totalRows: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'TOTAL_ROWS' },
    successRows: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'SUCCESS_ROWS' },
    failedRows: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'FAILED_ROWS' },
    status: { type: DataTypes.STRING, allowNull: false, field: 'STATUS' },
    validRows: { type: DataTypes.TEXT, field: 'VALID_ROWS' },
    uploadedBy: { type: DataTypes.INTEGER, allowNull: false, field: 'UPLOADED_BY' },
    uploadedAt: { type: DataTypes.DATE, field: 'UPLOADED_AT' } },
  { ...base, tableName: 'BULK_UPLOAD' },
);

export class BulkUploadError extends Model<InferAttributes<BulkUploadError>, InferCreationAttributes<BulkUploadError>> {
  declare errorId: CreationOptional<number>;
  declare uploadId: number;
  declare rowNo: number;
  declare columnName: string | null;
  declare message: string;
}
BulkUploadError.init(
  { errorId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, field: 'ERROR_ID' },
    uploadId: { type: DataTypes.INTEGER, allowNull: false, field: 'UPLOAD_ID' },
    rowNo: { type: DataTypes.INTEGER, allowNull: false, field: 'ROW_NO' },
    columnName: { type: DataTypes.STRING, field: 'COLUMN_NAME' },
    message: { type: DataTypes.STRING, allowNull: false, field: 'MESSAGE' } },
  { ...base, tableName: 'BULK_UPLOAD_ERROR' },
);
