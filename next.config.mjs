/** @type {import('next').NextConfig} */
function buildCsp(isDev) {
  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} https://connect.facebook.net https://s3.tradingview.com https://*.tradingview.com https://pagead2.googlesyndication.com https://*.googlesyndication.com https://www.googletagmanager.com`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://www.facebook.com https://*.tradingview.com https://*.supabase.co https://pagead2.googlesyndication.com https://*.googlesyndication.com https://googleads.g.doubleclick.net https://www.googletagmanager.com https://www.velarion.co.ke https://velarion.co.ke",
    "connect-src 'self' https://www.facebook.com https://*.supabase.co wss://*.supabase.co https://*.tradingview.com https://api.velarion.co.ke https://generativelanguage.googleapis.com",
    "frame-src 'self' https://*.tradingview.com https://*.tradingview-widget.com https://googleads.g.doubleclick.net https://*.googlesyndication.com",
    "media-src 'self' blob: data:",
  ];

  if (!isDev) {
    directives.push('upgrade-insecure-requests');
  }

  return directives.join('; ');
}

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingIncludes: {
    '/api/admin/vps-update': ['./deploy/vps_update.zip'],
  },
  experimental: {
    agentUpgrade: 'security',
  },
  // No /api/py proxy: the unconnected Python service is not an access authority.
  async headers() {
    const isDev = process.env.NODE_ENV !== 'production';
    const csp = buildCsp(isDev);

    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(), payment=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'Content-Security-Policy', value: csp },
        ],
      },
      { source: '/api/:path*', headers: [{ key: 'Cache-Control', value: 'private, no-store, max-age=0' }] },
      { source: '/forex_curriculum.js', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
    ];
  },
};
export default nextConfig;
