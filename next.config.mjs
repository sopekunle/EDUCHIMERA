/** @type {import('next').NextConfig} */
const nextConfig = {
  // pdf-parse uses Node.js modules — keep it server-side only
  experimental: {
    serverComponentsExternalPackages: ['pdf-parse'],
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '*.supabase.co' },
    ],
  },
}

export default nextConfig
