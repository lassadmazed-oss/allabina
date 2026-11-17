import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // جذر المشروع هو هذا المجلّد، لا أوّل package-lock يُعثر عليه فوقه
  outputFileTracingRoot: dirname(fileURLToPath(import.meta.url)),
  // بناء تجريبي في مجلّد آخر (NEXT_DIST_DIR=.next-check) لا يكسر خادم التطوير الشغّال
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // رفع الملفّات يمرّ بالعمليات (server actions): صورة 5 ميغا، وثيقة 8 (lib/files.ts)
  experimental: { serverActions: { bodySizeLimit: '10mb' } },
}

export default nextConfig
