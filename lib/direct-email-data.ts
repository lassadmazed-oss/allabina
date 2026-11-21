import type { EmailData, EmailLocale } from '@/lib/email-templates'

/** من يكتبلو الفريق، وملخّص ملفّو بلغتو (يتحسب في lib/direct-email.ts). صافي: يُستعمل في المعاينة زادة */
export type DirectTarget = {
  audience: 'client' | 'partner'
  id: string
  name: string
  email: string | null
  locale: EmailLocale
  recap: [string, string][]
  link: [string, string]
}

/** الرسالة كما يكتبها الفريق ← كلّ سطر فقرة (الأسطر الفارغة تسقط)؛ والملخّص والرابط من الملفّ */
export function directData(target: DirectTarget, subject: string, message: string, signature?: string): EmailData {
  const paragraphs = message
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((p) => p.trim())
    .filter(Boolean)
  return { company: target.name, notice: { subject, intro: paragraphs, recap: target.recap, next: [], link: target.link }, ...(signature ? { signature } : {}) }
}
