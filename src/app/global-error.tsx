'use client';
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'Segoe UI, Arial, sans-serif', display: 'grid', placeItems: 'center', minHeight: '100vh', margin: 0, color: '#14213D', textAlign: 'center' }}>
        <div>
          <h2 style={{ color: '#0B2A5B' }}>Something went wrong</h2>
          {error.digest && <p style={{ color: '#6B7894', fontSize: 12 }}>Reference: {error.digest}</p>}
          <button onClick={() => reset()} style={{ background: '#0B2A5B', color: '#fff', border: 0, padding: '8px 18px', borderRadius: 6, cursor: 'pointer' }}>Try again</button>
        </div>
      </body>
    </html>
  );
}
