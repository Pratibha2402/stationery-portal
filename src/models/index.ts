import { EmployeeMaster, isPortalEligible } from './employee';
import { GradeRank, UnitMaster, ItemCategory, Role } from './master';
import { ItemMaster, ItemStockBatch, ItemAudit, ItemAttachment } from './item';
import { BulkUpload, BulkUploadError } from './upload';
import { StationeryRequest, StationeryRequestItem, RequestHistory, DeptApprover, RequestApprover } from './request';
import { StockLedger, EmailOutbox } from './ledger';

// ---- Associations (all explicit foreign keys are the attribute names above) ----
// In dev, hot reload can re-run this file while the model classes are kept, so guard against defining them twice.
if (!ItemMaster.associations.unit) {
  ItemMaster.belongsTo(UnitMaster, { foreignKey: 'unitId', as: 'unit' });
  ItemMaster.belongsTo(ItemCategory, { foreignKey: 'categoryId', as: 'category' });
  ItemMaster.hasMany(ItemStockBatch, { foreignKey: 'itemId', as: 'batches' });
  ItemStockBatch.belongsTo(ItemMaster, { foreignKey: 'itemId', as: 'item' });
  ItemMaster.hasMany(ItemAudit, { foreignKey: 'itemId', as: 'audits' });
  ItemAudit.belongsTo(ItemMaster, { foreignKey: 'itemId', as: 'item' });
  ItemAudit.hasMany(ItemAttachment, { foreignKey: 'auditId', as: 'attachments' });
  ItemAttachment.belongsTo(ItemAudit, { foreignKey: 'auditId', as: 'audit' });

  BulkUpload.hasMany(BulkUploadError, { foreignKey: 'uploadId', as: 'errors' });

  StationeryRequest.hasMany(StationeryRequestItem, { foreignKey: 'requestId', as: 'lines' });
  StationeryRequestItem.belongsTo(StationeryRequest, { foreignKey: 'requestId', as: 'request' });
  StationeryRequestItem.belongsTo(ItemMaster, { foreignKey: 'itemId', as: 'item' });
  StationeryRequest.hasMany(RequestHistory, { foreignKey: 'requestId', as: 'history' });

  // Employee links are by empno only. No FK exists to M_EMPLOYEE_ALL, so these are query-time joins.
  StationeryRequest.belongsTo(EmployeeMaster, { foreignKey: 'requesterEmpNo', targetKey: 'empNo', as: 'requester', constraints: false });
  StationeryRequest.belongsTo(EmployeeMaster, { foreignKey: 'hodEmpNo', targetKey: 'empNo', as: 'hod', constraints: false });

  StockLedger.belongsTo(ItemMaster, { foreignKey: 'itemId', as: 'item' });
}

export {
  EmployeeMaster, isPortalEligible, GradeRank, UnitMaster, ItemCategory, Role,
  ItemMaster, ItemStockBatch, ItemAudit, ItemAttachment, BulkUpload, BulkUploadError,
  StationeryRequest, StationeryRequestItem, RequestHistory, DeptApprover, RequestApprover, StockLedger, EmailOutbox,
};
export { sequelize } from '@/lib/db';
