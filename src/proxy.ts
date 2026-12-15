// Next.js 16 name for middleware. Same check as your middleware.ts, plus:
//  - a matcher so static files do not each call the central auth server
//  - /api/* gets a JSON 401 instead of an HTML redirect
//  - a central-server outage returns 503 instead of crashing
import { NextResponse, type NextRequest } from 'next/server';
import getCentralSession from '@/app/api/auth/central-session';

export async function proxy(request: NextRequest) {
  const ipAddress =
    request.headers.get('x-forwarded-for') || request.headers.get('socket.remoteAddress');

  let response;
  try {
    response = await getCentralSession({
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        ipAddress: process.env.NODE_ENV === 'development' ? process.env.LOCALHOST_IP : ipAddress,
      }),
      cache: 'no-store',
    });
  } catch (e) {
    console.error('Central auth unreachable', e);
    return new NextResponse('Authentication service unavailable', { status: 503 });
  }

  if (response?.status !== 'SUCCESS' || response.session?.status !== 'VALID') {
    if (request.nextUrl.pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
    }
    return NextResponse.redirect(process.env.CENTRAL_SIGNIN_URL as string);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|unauthorized|api/mail/|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)'],
};
