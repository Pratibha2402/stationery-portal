'use client';
import { useRouter } from 'next/navigation';
import { Box, alpha } from '@mui/material';
import { DataGrid, type DataGridProps, type GridValidRowModel } from '@mui/x-data-grid';

/**
 * The portal's one data grid. Every list uses it, so they all share the same look and the same built-in tools:
 * sort (click a heading), filter (any column, several rules), show/hide and resize columns, density, quick search,
 * CSV export and print. Rows can open a page when clicked anywhere on the row.
 * Data is loaded once (up to the caps in the lists' queries), so sorting and filtering work over ALL loaded rows, not just one page.
 */
export type AppGridProps<R extends GridValidRowModel> = Omit<DataGridProps<R>, 'rows' | 'columns' | 'onRowClick'> & {
  rows: R[];
  columns: DataGridProps<R>['columns'];
  /** Opens this address when the row is clicked (Ctrl/Cmd-click opens a new tab). */
  rowHref?: (row: R) => string;
  csvName?: string;
  emptyText?: string;
};

export default function AppGrid<R extends GridValidRowModel>({ rows, columns, rowHref, csvName = 'export', emptyText = 'Nothing to show.', sx, initialState, slotProps, ...rest }: AppGridProps<R>) {
  const router = useRouter();
  return (
    <Box sx={{ width: '100%' }}>
      <DataGrid
        rows={rows}
        columns={columns}
        autoHeight
        showToolbar
        disableRowSelectionOnClick
        pageSizeOptions={[10, 25, 50, 100]}
        getRowHeight={() => 'auto'}
        initialState={{ pagination: { paginationModel: { pageSize: 25, page: 0 } }, ...initialState }}
        onRowClick={rowHref ? (p, e) => {
          if ((e.target as HTMLElement).closest('a,button,input,[role="button"]')) return;
          if (window.getSelection()?.toString()) return;
          const href = rowHref(p.row as R);
          if (e.metaKey || e.ctrlKey) window.open(href, '_blank', 'noopener'); else router.push(href);
        } : undefined}
        slotProps={{
          ...slotProps,
          toolbar: { csvOptions: { fileName: csvName, utf8WithBom: true }, printOptions: { disableToolbarButton: false }, ...(slotProps?.toolbar as object) },
        }}
        localeText={{ noRowsLabel: emptyText, noResultsOverlayLabel: 'No rows match these filters.' }}
        sx={[
          (t) => ({
            bgcolor: 'background.paper',
            borderColor: 'divider',
            borderRadius: 2,
            boxShadow: '0 1px 2px rgba(15,23,42,.06)',
            fontSize: 14,
            '--DataGrid-t-header-background-base': alpha(t.palette.primary.main, 0.06),
            '& .MuiDataGrid-columnHeaders': { borderBottom: `2px solid ${t.palette.secondary.main}` },
            '& .MuiDataGrid-columnHeaderTitle': { fontWeight: 700, color: 'primary.main', textTransform: 'uppercase', letterSpacing: 0.5, fontSize: 12 },
            '& .MuiDataGrid-row:nth-of-type(even)': { bgcolor: alpha(t.palette.primary.main, 0.025) },
            '& .MuiDataGrid-row.Mui-selected, & .MuiDataGrid-row:hover': { bgcolor: alpha(t.palette.primary.main, 0.07) },
            '& .MuiDataGrid-row:hover .row-go': { opacity: 1, transform: 'translateX(2px)' },
            '& .MuiDataGrid-columnSeparator': { color: 'transparent' },
            '& .MuiDataGrid-cell': { display: 'flex', alignItems: 'center', py: 1.1, outline: 'none !important', borderColor: alpha(t.palette.divider, 0.6) },
            '& .MuiDataGrid-row:hover': { bgcolor: alpha(t.palette.primary.main, 0.05) },
            '& .MuiDataGrid-toolbarContainer': { p: 1, gap: 0.5, borderBottom: `1px solid ${t.palette.divider}` },
            '& .MuiDataGrid-footerContainer': { borderTop: `1px solid ${t.palette.divider}` },
            ...(rowHref ? { '& .MuiDataGrid-row': { cursor: 'pointer' } } : {}),
          }),
          ...(Array.isArray(sx) ? sx : [sx]),
        ]}
        {...rest}
      />
    </Box>
  );
}
