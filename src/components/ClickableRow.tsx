'use client';
import { useRouter } from 'next/navigation';
import { TableRow, type TableRowProps } from '@mui/material';

/**
 * A table row that opens `href` when clicked anywhere on it. The link inside the row stays, so keyboard and screen-reader
 * users still have a real link; clicks on buttons, links or inputs inside the row keep their own behaviour, and
 * Ctrl/Cmd/middle-click opens a new tab as usual.
 */
export default function ClickableRow({ href, sx, children, ...rest }: TableRowProps & { href: string }) {
  const router = useRouter();
  return (
    <TableRow
      hover
      {...rest}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a,button,input,select,textarea,label,[role="button"]')) return;
        if (e.metaKey || e.ctrlKey) { window.open(href, '_blank', 'noopener'); return; }
        if (window.getSelection()?.toString()) return; // the user was selecting text
        router.push(href);
      }}
      sx={[{ cursor: 'pointer' }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      {children}
    </TableRow>
  );
}
