'use client';
import { Fragment } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Next.js 16 (cacheComponents) keeps a page you navigate away from alive in the background, so when you come
 * back (Back button or a menu click) every open dialog, typed value and dropdown choice is still there.
 * For this portal that is unwanted: a half-filled request or an open "Reject" box must not reappear later.
 * Giving the page area a key that changes with the path makes React build the new page from scratch.
 * (Changing only the filters in the address bar keeps the same path, so search and filters behave as before.)
 */
export default function FreshOnReturn({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return <Fragment key={path}>{children}</Fragment>;
}
