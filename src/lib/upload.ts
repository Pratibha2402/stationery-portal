import ExcelJS from 'exceljs';
import { notifyBulkUpload } from './notify';
import { Op } from 'sequelize';
import { checkUpload, removeUploads, saveUpload } from './files';
import { CODE_RE, PO_RE, UserError, audit, dateError, lockItem, remarksError, todayIST, userError } from './items';
import { COLUMNS, MAX_ROWS, SHEET } from './template';
import { ci } from './search';
import {
  BulkUpload, BulkUploadError, ItemCategory, ItemMaster, ItemStockBatch, StockLedger, UnitMaster, sequelize,
} from '@/models';

/* ------------------------------------------------------------------ types */
export type ParsedRow = {
  row: number;                 // Excel row number
  code: string;                // '' = generate
  name: string; description: string;
  categoryId: number | null; unitId: number;
  reorder: number; qty: number; po: string; date: string;
  itemId: number | null;       // set when the code matched an existing item
};
export type RowError = { row: number; column: string | null; message: string };
export type PreviewRow = { row: number; kind: 'NEW' | 'STOCK'; code: string; name: string; unit: string; qty: number; po: string; date: string };
export type CheckOutcome =
  | { ok: false; error: string }
  | { ok: true; uploadId: number; valid: boolean; total: number; errorCount: number; errors: RowError[]; preview: PreviewRow[]; summary: { newItems: number; stockRows: number; totalQty: number } };

const clean = (v: unknown) => String(v ?? '').trim();
const FORMULA_START = /^[=+\-@]/;

/* ------------------------------------------------------------------ reading the workbook */
class CellProblem extends Error {}

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (typeof v === 'string') return v.trim();
  const o = v as unknown as Record<string, unknown>;
  if ('formula' in o || 'sharedFormula' in o) throw new CellProblem('Formulas are not allowed. Paste values only.');
  if ('error' in o) throw new CellProblem('The cell contains an Excel error value.');
  if (Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((r) => r.text).join('').trim();
  if (typeof o.text === 'string') return o.text.trim();
  throw new CellProblem('Unsupported cell content.');
}

function parseDate(s: string): string | null {
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  let y: number, mo: number, d: number;
  if (m) { y = +m[1]!; mo = +m[2]!; d = +m[3]!; }
  else if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s))) { d = +m[1]!; mo = +m[2]!; y = +m[3]!; }
  else return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

type Raw = { row: number; v: Record<(typeof COLUMNS)[number], string>; bad: RowError[] };

async function readSheet(buffer: Buffer): Promise<{ rows: Raw[] } | { error: string }> {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buffer as unknown as ArrayBuffer); } catch { return { error: 'The file could not be read as an Excel (.xlsx) workbook.' }; }
  const ws = wb.getWorksheet(SHEET) ?? wb.worksheets[0];
  if (!ws) return { error: 'The workbook has no sheets.' };
  const norm = (s: string) => s.replace(/\*/g, '').trim().toLowerCase();
  const header = COLUMNS.map((_, i) => { try { return norm(cellText(ws.getRow(1).getCell(i + 1).value)); } catch { return ''; } });
  const bad = COLUMNS.findIndex((c, i) => header[i] !== c.toLowerCase());
  if (bad >= 0) return { error: `Column ${bad + 1} of the header row should be "${COLUMNS[bad]}". Please use the downloaded template without changing the header row.` };
  if (ws.rowCount > MAX_ROWS + 1 + 200) return { error: `The sheet is too large. Maximum ${MAX_ROWS} rows.` };

  const rows: Raw[] = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const wr = ws.getRow(r);
    const v = {} as Raw['v']; const errs: RowError[] = []; let any = false;
    COLUMNS.forEach((c, i) => {
      try { v[c] = cellText(wr.getCell(i + 1).value); } catch (e) { v[c] = ''; errs.push({ row: r, column: c, message: e instanceof CellProblem ? e.message : 'Unreadable cell.' }); }
      if (v[c] || errs.length) any = true;
    });
    if (any) rows.push({ row: r, v, bad: errs });
  }
  if (rows.length > MAX_ROWS) return { error: `Too many rows (${rows.length}). Maximum ${MAX_ROWS} per file; split the file.` };
  if (!rows.length) return { error: 'The file has no data rows.' };
  return { rows };
}

/* ------------------------------------------------------------------ validating rows */
async function inChunks<T>(ids: string[], load: (chunk: string[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += 400) out.push(...(await load(ids.slice(i, i + 400))));
  return out;
}

async function validate(raws: Raw[], defaultPo: string): Promise<{ parsed: ParsedRow[]; errors: RowError[]; preview: PreviewRow[] }> {
  const [units, cats] = await Promise.all([UnitMaster.findAll({ where: { isActive: 1 } }), ItemCategory.findAll({ where: { isActive: 1 } })]);
  const unitBy = new Map<string, UnitMaster>(); units.forEach((u) => { unitBy.set(u.unitCode.toLowerCase(), u); unitBy.set(u.unitName.toLowerCase(), u); });
  const catBy = new Map(cats.map((c) => [c.categoryName.toLowerCase(), c]));
  const codes = [...new Set(raws.map((r) => r.v['Item Code'].toUpperCase()).filter(Boolean))];
  const found = await inChunks(codes, (chunk) => ItemMaster.findAll({ where: { itemCode: { [Op.in]: chunk } } }));
  const itemBy = new Map(found.map((i) => [i.itemCode, i]));
  const unitById = new Map(units.map((u) => [u.unitId, u]));

  const errors: RowError[] = []; const parsed: ParsedRow[] = []; const preview: PreviewRow[] = [];
  const newCodes = new Set<string>(); const codePo = new Set<string>(); const blankNames = new Set<string>();

  for (const raw of raws) {
    const r = raw.row; const v = raw.v;
    const errs: RowError[] = [...raw.bad];
    const e = (column: (typeof COLUMNS)[number], message: string) => errs.push({ row: r, column, message });

    for (const c of ['Item Code', 'Item Name', 'Category', 'Unit', 'PO Number', 'Description'] as const) {
      if (FORMULA_START.test(v[c])) e(c, 'Text cannot start with = + - or @.');
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v[c])) e(c, 'Contains unsupported characters.');
    }
    const code = v['Item Code'].toUpperCase();
    if (code && !CODE_RE.test(code)) e('Item Code', 'Use 2 to 30 capital letters, digits or . _ - /');
    const item = code ? itemBy.get(code) ?? null : null;
    if (item?.isDeleted === 1) e('Item Code', 'This item was deleted and its code cannot be reused.');

    const unitText = v['Unit'];
    const unit = unitText ? unitBy.get(unitText.toLowerCase()) : undefined;
    if (unitText && !unit) e('Unit', `Unit "${unitText}" does not exist or is inactive.`);

    const qtyText = v['Quantity'];
    const qty = /^\d{1,7}$/.test(qtyText) ? Number(qtyText) : /^\d{1,7}\.0+$/.test(qtyText) ? Number(qtyText.split('.')[0]) : null;
    if (qty === null) e('Quantity', 'Quantity is required: a whole number from 0 to 9,999,999.');

    const po = v['PO Number'] || defaultPo;
    if (po && !PO_RE.test(po)) e('PO Number', 'PO number may contain letters, digits, space and . _ - / (up to 50).');
    let date = todayIST();
    if (v['Received Date']) { const d = parseDate(v['Received Date']); if (!d) e('Received Date', 'Use yyyy-mm-dd or dd-mm-yyyy.'); else { date = d; const de = dateError(d); if (de) e('Received Date', de); } }

    let reorder = 0;
    if (v['Reorder Level']) { if (/^\d{1,7}(\.0+)?$/.test(v['Reorder Level'])) reorder = Number(v['Reorder Level'].split('.')[0]); else e('Reorder Level', 'Whole number, 0 or more.'); }
    if (v['Description'].length > 500) e('Description', 'At most 500 characters.');

    let categoryId: number | null = null;
    if (v['Category']) { const c = catBy.get(v['Category'].toLowerCase()); if (!c) e('Category', `Category "${v['Category']}" does not exist or is inactive.`); else categoryId = c.categoryId; }

    if (item && item.isDeleted !== 1) {
      if (unit && unit.unitId !== item.unitId) e('Unit', `Unit differs from the item's unit (${unitById.get(item.unitId)?.unitCode ?? '?'}).`);
      if (qty !== null && qty < 1) e('Quantity', 'Quantity must be at least 1 for an existing item.');
      if (!po) e('PO Number', 'PO number is required (or enter a default PO number).');
      if (po) { const k = `${code}|${po.toLowerCase()}`; if (codePo.has(k)) e('PO Number', `Item ${code} with PO ${po} appears twice in this file.`); codePo.add(k); }
    } else if (!item) {
      if (!v['Item Name'] || v['Item Name'].length > 150) e('Item Name', 'New item: name is required (up to 150 characters).');
      if (!unit) { if (!unitText) e('Unit', 'New item: unit is required.'); }
      if (qty !== null && qty > 0 && !po) e('PO Number', 'PO number is required when quantity is entered (or enter a default PO number).');
      if (code) { if (newCodes.has(code)) e('Item Code', `New code ${code} appears twice in this file.`); newCodes.add(code); }
      else { const k = v['Item Name'].toLowerCase(); if (k) { if (blankNames.has(k)) e('Item Name', 'The same new item name appears twice without a code.'); blankNames.add(k); } }
    }

    if (errs.length) { errors.push(...errs); continue; }
    const row: ParsedRow = {
      row: r, code, name: item ? item.itemName : v['Item Name'], description: v['Description'], categoryId,
      unitId: item ? item.unitId : unit!.unitId, reorder, qty: qty!, po, date, itemId: item ? item.itemId : null,
    };
    parsed.push(row);
    preview.push({ row: r, kind: item ? 'STOCK' : 'NEW', code: code || '(auto)', name: row.name, unit: unitById.get(row.unitId)?.unitCode ?? '', qty: row.qty, po: row.qty > 0 ? po : '', date: row.qty > 0 ? date : '' });
  }
  return { parsed, errors, preview };
}

/* ------------------------------------------------------------------ step 1: check the file */
export async function validateUpload(by: number, fd: FormData): Promise<CheckOutcome> {
  const file = fd.get('file');
  const defaultPo = clean(fd.get('defaultPo'));
  const remarks = clean(fd.get('remarks'));
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: 'Choose the Excel file to upload.' };
  if (!/\.xlsx$/i.test(file.name)) return { ok: false, error: 'Only .xlsx files are accepted. Use the downloaded template.' };
  const badR = remarksError(remarks);
  if (badR) return { ok: false, error: badR };
  if (defaultPo && !PO_RE.test(defaultPo)) return { ok: false, error: 'Default PO number may contain letters, digits, space and . _ - / (up to 50).' };

  const checked = await checkUpload(file, 'document');
  if (typeof checked === 'string') return { ok: false, error: checked };
  const sheet = await readSheet(checked.buffer);
  if ('error' in sheet) return { ok: false, error: sheet.error };

  const { parsed, errors, preview } = await validate(sheet.rows, defaultPo);
  const valid = errors.length === 0;
  let stored: string | null = null;
  if (valid) stored = await saveUpload(checked, 'document');

  let uploadId: number;
  try {
    const up = await BulkUpload.create({
      fileName: checked.originalName, defaultPoNo: defaultPo || null, storedName: stored, remarks, totalRows: sheet.rows.length,
      successRows: 0, failedRows: valid ? 0 : new Set(errors.map((x) => x.row)).size,
      status: valid ? 'VALIDATED' : 'FAILED', validRows: valid ? JSON.stringify(parsed) : null, uploadedBy: by,
    });
    uploadId = up.uploadId;
    const keep = errors.slice(0, 500);
    for (const x of keep) await BulkUploadError.create({ uploadId, rowNo: x.row, columnName: x.column, message: x.message.slice(0, 300) });
  } catch (e) {
    if (stored) await removeUploads([{ name: stored, kind: 'document' }]);
    throw e;
  }
  return {
    ok: true, uploadId, valid, total: sheet.rows.length, errorCount: errors.length, errors: errors.slice(0, 200), preview: preview.slice(0, 100),
    summary: { newItems: parsed.filter((p) => !p.itemId).length, stockRows: parsed.filter((p) => p.itemId).length, totalQty: parsed.reduce((a, p) => a + p.qty, 0) },
  };
}

/* ------------------------------------------------------------------ step 2: confirm and import */
async function allocateCodes(rows: ParsedRow[], t: import('sequelize').Transaction): Promise<Map<number, string>> {
  const need = rows.filter((r) => !r.itemId && !r.code);
  const out = new Map<number, string>();
  if (!need.length) return out;
  const prefixOf = new Map<number, string>();
  const catIds = [...new Set(need.map((r) => r.categoryId).filter((x): x is number => !!x))];
  if (catIds.length) (await ItemCategory.findAll({ where: { categoryId: { [Op.in]: catIds } }, transaction: t })).forEach((c) => prefixOf.set(c.categoryId, c.codePrefix || 'ITM'));
  const counter = new Map<string, number>();
  for (const r of need) {
    const prefix = r.categoryId ? prefixOf.get(r.categoryId) ?? 'ITM' : 'ITM';
    if (!counter.has(prefix)) {
      const existing = await ItemMaster.findAll({ attributes: ['itemCode'], where: ci('ITEM_CODE', `${prefix}-`), transaction: t });
      const re = new RegExp(`^${prefix}-(\\d+)$`); let max = 0;
      for (const x of existing) { const m = re.exec(x.itemCode); if (m) max = Math.max(max, Number(m[1])); }
      counter.set(prefix, max);
    }
    const n = counter.get(prefix)! + 1; counter.set(prefix, n);
    out.set(r.row, `${prefix}-${String(n).padStart(4, '0')}`);
  }
  return out;
}

export async function commitUpload(by: number, uploadId: number): Promise<{ ok: true; imported: number; newItems: number } | { ok: false; error: string }> {
  try {
    return await sequelize.transaction(async (t) => {
      const up = await BulkUpload.findByPk(uploadId, { transaction: t, lock: true });
      if (!up || up.uploadedBy !== by) throw new UserError('Upload not found.');
      if (up.status === 'COMMITTED') throw new UserError('This upload has already been imported.');
      if (up.status !== 'VALIDATED' || !up.validRows) throw new UserError('This upload has errors and cannot be imported. Fix the file and upload it again.');
      const rows = JSON.parse(up.validRows) as ParsedRow[];
      const generated = await allocateCodes(rows, t);
      let newItems = 0;

      for (const r of rows) {
        let itemId: number; let balance: number;
        if (r.itemId) {
          const item = await lockItem(r.itemId, t);
          balance = item.availableQty + r.qty;
          if (balance > 2_000_000_000) throw new UserError(`Row ${r.row}: resulting stock is too large.`);
          await item.update({ availableQty: balance, updatedBy: by, updatedAt: new Date() }, { transaction: t });
          itemId = item.itemId;
        } else {
          const code = r.code || generated.get(r.row)!;
          if (await ItemMaster.count({ where: { itemCode: code }, transaction: t })) throw new UserError(`Row ${r.row}: item code ${code} was created by someone else meanwhile. Upload the file again.`);
          const item = await ItemMaster.create({
            itemCode: code, itemName: r.name, description: r.description || null, categoryId: r.categoryId, unitId: r.unitId,
            availableQty: r.qty, reorderLevel: r.reorder, imagePath: null, createdBy: by,
          }, { transaction: t });
          itemId = item.itemId; balance = r.qty; newItems++;
        }
        const a = await audit(t, {
          itemId, action: 'BULK_UPLOAD', poNo: r.qty > 0 ? r.po : null, remarks: up.remarks, by, uploadId,
          newValues: { excelRow: r.row, ...(r.itemId ? {} : { itemName: r.name }), qty: r.qty, ...(r.qty > 0 ? { receivedDate: r.date, balance } : {}) },
        });
        if (r.qty > 0) {
          const b = await ItemStockBatch.create({ itemId, poNo: r.po, receivedQty: r.qty, remainingQty: r.qty, receivedDate: r.date, source: 'UPLOAD', uploadId, remarks: up.remarks, createdBy: by }, { transaction: t });
          await StockLedger.create({ itemId, stockBatchId: b.stockBatchId, poNo: r.po, txnType: 'ADD', qtyChange: r.qty, balanceQty: balance, requestId: null, uploadId, auditId: a.auditId, remarks: up.remarks, createdBy: by }, { transaction: t });
        }
      }
      await up.update({ status: 'COMMITTED', successRows: rows.length, failedRows: 0 }, { transaction: t });
      await notifyBulkUpload(t, by, { rows: rows.length, newItems, remarks: up.remarks });
      return { ok: true as const, imported: rows.length, newItems };
    });
  } catch (e) {
    const r = userError(e);
    if (r && !r.ok) return { ok: false, error: r.error };
    throw e;
  }
}
