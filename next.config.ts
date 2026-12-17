import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

// Content-Security-Policy. MUI/Emotion injects <style> tags and Next injects small inline scripts,
// so 'unsafe-inline' is kept for those two; everything else is locked to this site.
// If you later add a nonce-based CSP in proxy.ts you can drop 'unsafe-inline' from script-src.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'" + (dev ? " ws: wss:" : ""),
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  // Only meaningful over HTTPS (ignored on http://localhost). Remove if the site is HTTP-only inside your network.
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  // Database drivers must run as plain Node modules, not be bundled.
  serverExternalPackages: ["sequelize", "oracledb", "exceljs"],
  
  cacheComponents: true,
  allowedDevOrigins: ["10.15.68.44", "localhost:3000","https://rndapps.indianoil.in"],
  poweredByHeader: false,            // do not advertise "X-Powered-By: Next.js"
  productionBrowserSourceMaps: false, // never ship source code to browsers
  experimental: {
    // Server actions that carry file uploads (up to 5 attachments x 5 MB + 1 image) need more than the 1 MB default.
    serverActions: {
      bodySizeLimit: "30mb",
      // If a reverse proxy changes the Host header, list the public host name here, e.g. ["rndapps.indianoil.in"].
      // Server actions reject requests whose Origin does not match (CSRF protection), so keep this list short.
      ...(process.env.ALLOWED_ORIGINS ? { allowedOrigins: process.env.ALLOWED_ORIGINS.split(",").map((s) => s.trim()) } : {}),
    },
    optimizePackageImports: ["@mui/material", "@mui/icons-material", "@mui/x-data-grid"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // If the app is served under https://rndapps.indianoil.in/stationery-portal (your sign-in URL
  // redirects to /stationery-portal), uncomment:
  // basePath: "/stationery-portal",
};

export default nextConfig;
