import type { NextConfig } from "next";
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin();

function buildApiOrigins(): { httpOrigin: string; wsOrigin: string } {
  const raw = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
  try {
    const parsed = new URL(raw);
    const httpOrigin = parsed.origin;
    const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsOrigin = `${wsProtocol}//${parsed.host}`;
    return { httpOrigin, wsOrigin };
  } catch {
    return { httpOrigin: 'http://localhost:5000', wsOrigin: 'ws://localhost:5000' };
  }
}

const { httpOrigin, wsOrigin } = buildApiOrigins();
const isDev = process.env.NODE_ENV !== 'production';

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  `img-src 'self' data: blob: https://res.cloudinary.com ${httpOrigin} https://*.onrender.com https://alfattahnikkah.com https://www.alfattahnikkah.com`,
  "font-src 'self' data: https://fonts.gstatic.com",
  "media-src 'self' blob: https://res.cloudinary.com",
  `connect-src 'self' https://api.postalpincode.in ${httpOrigin} ${wsOrigin} https://*.onrender.com wss://*.onrender.com https://alfattahnikkah.com https://www.alfattahnikkah.com`,
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        pathname: '/**',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: cspDirectives,
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains; preload',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
