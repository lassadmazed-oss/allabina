/**
 * اسم كعكة الجلسة — واحد في الـmiddleware وفي عميل التوثيق.
 *
 * الاسم الافتراضي عند Supabase يُشتقّ من عنوان القاعدة («sb-127-auth-token»
 * لكلّ قاعدة محلّية)، والكعكات لا تفرّق بين منافذ localhost: مشروعان محلّيان
 * يتبادلان جلسةً لا تخصّ أحدهما. اسم صريح يقطع ذلك.
 */
export const SESSION_COOKIE = 'labina-session'

/**
 * خصائص الكعكة (السيكيوريتي، 24/11/2026). افتراض Supabase يخلّيها مقروءة بالجافاسكريبت (httpOnly: false) وبلا
 * Secure، وما فمّا حتّى سكريبت في المتصفّح يحتاجها: الجلسة تُقرأ في الخادم وحده. مخبّية على الجافاسكريبت، أيّ
 * سكريبت دخيل ما ينجمش يسرقها؛ وSecure: ما تمشيش كان على https (على حاسوب التطوير http، فتبقى بلاها).
 */
export const SESSION_COOKIE_OPTIONS = {
  name: SESSION_COOKIE,
  path: '/',
  sameSite: 'lax',
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
} as const
