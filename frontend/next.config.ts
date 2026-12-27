import type { NextConfig } from "next";

// Server-side only. There is deliberately no NEXT_PUBLIC_ prefix: the browser
// bundle must never contain the backend's address.

function resolveBackendOrigin(): string {
  const raw = process.env.BACKEND_ORIGIN;
  if (!raw) {
    throw new Error("BACKEND_ORIGIN is not set, put it in frontend/.env.local; on Vercel, add it to the project settings > Environment Variables.");
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`BACKEND_ORIGIN is not a valid URL: ${raw}`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`BACKEND_ORIGIN must be an http or https URL, got: ${raw}`);
  }

  return url.origin; // also drops any trailing slash
}

const backendOrigin = resolveBackendOrigin();

// Sent with every response. 'unsafe-inline' stays because Next.js puts small inline scripts in each
// page, and removing it needs a new nonce per request, which would stop the page being static. The
// policy still blocks framing, and stops pages loading code from, or sending data to, other sites.
const isDev = process.env.NODE_ENV === "development";

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`, // next dev needs eval
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${backendOrigin}/:path*`,
      },
    ];
  },
};

export default nextConfig;