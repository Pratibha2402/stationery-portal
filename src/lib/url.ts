/** Client-side fetch() does not add Next's basePath. Set NEXT_PUBLIC_BASE_PATH=/stationery-portal if you use basePath. */
export const apiUrl = (path: string) => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}${path}`;
