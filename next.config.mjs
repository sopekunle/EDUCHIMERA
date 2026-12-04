/** @type {import('next').NextConfig} */
const nextConfig = {
  // pdf-parse uses Node.js modules — keep it server-side only
  experimental: {
    serverComponentsExternalPackages: ['pdf-parse'],
    // Ensure Netlify bundles the pdfjs worker file alongside the route
    outputFileTracingIncludes: {
      '/api/lessons/process-file': [
        './node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs',
      ],
    },
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '*.supabase.co' },
    ],
  },
}

export default nextConfig
