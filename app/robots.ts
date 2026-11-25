import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/seo'

/**
 * /robots.txt (البحث، 25/11/2026): الواجهة العمومية مفتوحة لجوجل وبينغ ومحرّكات الذكاء الاصطناعي (GEO: تنجّم تقرا
 * الموقع وتذكرو في أجوبتها)، والفضاءات الخاصّة (الإدارة، الشريك، الحريف، الدخول، المشروع) والـAPI مسكّرة.
 */
const PRIVATE = ['/api/', '/ar/admin', '/fr/admin', '/ar/fournisseur', '/fr/fournisseur', '/ar/citoyen', '/fr/citoyen', '/ar/connexion', '/fr/connexion', '/ar/projet/', '/fr/projet/', '/ar/interdit', '/fr/interdit']

/** محرّكات الذكاء الاصطناعي اللي نحبّوها تقرا الواجهة (نفس القاعدة متاع الكلّ، مكتوبة بالإسم باش تكون واضحة) */
const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended', 'Bingbot', 'CCBot']

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: PRIVATE },
      { userAgent: AI_BOTS, allow: '/', disallow: PRIVATE },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  }
}
