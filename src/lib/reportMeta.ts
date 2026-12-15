// Pure data (no database imports) so the browser can use it too.
export const REPORTS = {
  requests: { title: 'Requests', note: 'Every request in the period, with requester, approver and status.', dates: true, status: true, dept: true },
  items: { title: 'Item-wise issues', note: 'Quantity issued per item in the period (only issued requests).', dates: true, status: false, dept: true },
  departments: { title: 'Department-wise', note: 'Requests and units issued per department in the period.', dates: true, status: false, dept: false },
  stock: { title: 'Stock position', note: 'Current stock of every item with its status and PO batches.', dates: false, status: false, dept: false },
  po: { title: 'PO-wise stock', note: 'Every PO batch: received, issued and remaining.', dates: false, status: false, dept: false },
} as const;
export type ReportType = keyof typeof REPORTS;
export const isReportType = (v: string): v is ReportType => Object.prototype.hasOwnProperty.call(REPORTS, v);

export type ReportFilters = { from: string; to: string; status: string; dept: string };
export type ReportData = { columns: string[]; rows: (string | number)[][]; truncated: boolean };
