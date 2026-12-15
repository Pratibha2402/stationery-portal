import ExcelJS from 'exceljs';
import { ItemCategory, UnitMaster } from '@/models';

/** Column order is fixed: the importer checks the header row against this list. */
export const COLUMNS = ['Item Code', 'Item Name', 'Category', 'Unit', 'Reorder Level', 'Quantity', 'PO Number', 'Received Date', 'Description'] as const;
export const SHEET = 'Stock Upload';
export const MAX_ROWS = 1000;

const NAVY = 'FF0B2A5B';

export async function buildTemplate(): Promise<Buffer> {
  const [units, cats] = await Promise.all([
    UnitMaster.findAll({ where: { isActive: 1 }, order: [['unitCode', 'ASC']] }),
    ItemCategory.findAll({ where: { isActive: 1 }, order: [['categoryName', 'ASC']] }),
  ]);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Stationery Portal';

  const ws = wb.addWorksheet(SHEET, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = COLUMNS.map((c) => ({ header: c + (['Quantity'].includes(c) ? ' *' : ''), key: c, width: Math.max(14, c.length + 6) }));
  ws.getColumn(2).width = 34; ws.getColumn(9).width = 36;
  const head = ws.getRow(1);
  head.height = 22;
  head.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
    c.alignment = { vertical: 'middle' };
  });
  // text format for code / PO so Excel does not turn "00123" into 123
  for (const col of [1, 7]) ws.getColumn(col).numFmt = '@';
  ws.getColumn(8).numFmt = 'yyyy-mm-dd';

  const lists = wb.addWorksheet('Lists', { state: 'hidden' });
  lists.getCell('A1').value = 'Units'; lists.getCell('B1').value = 'Categories';
  units.forEach((u, i) => { lists.getCell(`A${i + 2}`).value = u.unitCode; });
  cats.forEach((c, i) => { lists.getCell(`B${i + 2}`).value = c.categoryName; });
  const uEnd = Math.max(2, units.length + 1); const cEnd = Math.max(2, cats.length + 1);

  for (let r = 2; r <= MAX_ROWS + 1; r++) {
    ws.getCell(`D${r}`).dataValidation = { type: 'list', allowBlank: true, formulae: [`Lists!$A$2:$A$${uEnd}`], showErrorMessage: true, errorTitle: 'Unit', error: 'Pick a unit from the list.' };
    ws.getCell(`C${r}`).dataValidation = { type: 'list', allowBlank: true, formulae: [`Lists!$B$2:$B$${cEnd}`], showErrorMessage: true, errorTitle: 'Category', error: 'Pick a category from the list.' };
    ws.getCell(`E${r}`).dataValidation = { type: 'whole', operator: 'between', allowBlank: true, formulae: [0, 9999999], showErrorMessage: true, error: 'Whole number, 0 or more.' };
    ws.getCell(`F${r}`).dataValidation = { type: 'whole', operator: 'between', allowBlank: true, formulae: [0, 9999999], showErrorMessage: true, error: 'Whole number, 0 or more.' };
  }

  const info = wb.addWorksheet('Instructions');
  info.getColumn(1).width = 22; info.getColumn(2).width = 100;
  const lines: [string, string][] = [
    ['How it works', 'Each filled row is one stock receipt. Fill the "Stock Upload" sheet, then upload it on the Bulk upload page. The portal checks the whole file first and shows every problem; nothing is saved until you confirm.'],
    ['Existing item', 'Give its Item Code, Quantity and PO Number. A new PO batch is added to that item. Name, Category and Reorder Level are ignored. If you give a Unit it must match the item\'s unit.'],
    ['New item', 'Leave Item Code empty (it is generated from the category prefix, e.g. PEN-0001) or type a new code. Item Name and Unit are required. Quantity may be 0 (item is created with no stock).'],
    ['Item Code', 'Capital letters, digits and . _ - / (2 to 30 characters).'],
    ['Unit / Category', 'Pick from the drop-down. They must already exist in the portal (Admin > Units / Categories).'],
    ['Quantity *', 'Whole number. Required. Must be at least 1 for an existing item.'],
    ['PO Number', 'Required for every row with stock, unless you enter a default PO number on the upload page.'],
    ['Received Date', 'yyyy-mm-dd (or dd-mm-yyyy). Empty means today. Cannot be in the future.'],
    ['Limits', `Up to ${MAX_ROWS} rows, .xlsx only, 5 MB. Formulas are not accepted: paste values only. Text cells cannot start with = + - or @.`],
    ['Rules', 'The same Item Code with the same PO Number cannot appear twice in one file. Keep the header row exactly as it is.'],
  ];
  lines.forEach(([a, b], i) => {
    const r = info.getRow(i + 1);
    r.getCell(1).value = a; r.getCell(1).font = { bold: true };
    r.getCell(2).value = b; r.getCell(2).alignment = { wrapText: true, vertical: 'top' };
    r.getCell(1).alignment = { vertical: 'top' };
  });

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function buildErrorReport(errors: { row: number; column: string | null; message: string }[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Errors');
  ws.columns = [{ header: 'Excel row', key: 'row', width: 12 }, { header: 'Column', key: 'column', width: 20 }, { header: 'Problem', key: 'message', width: 90 }];
  ws.getRow(1).font = { bold: true };
  errors.forEach((e) => ws.addRow({ row: e.row, column: e.column ?? '', message: e.message }));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
