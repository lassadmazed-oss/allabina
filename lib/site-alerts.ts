import 'server-only'
import { addDays, tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

/**
 * تنبيهات الحضيرة متاع الصباح (30/11/2026، صاحب المشروع: «يظهر تنبيه إذا نهار تعدّى بلا رابور»، «كلّ السبت … يخلّص
 * الخدّام»): الكرون متاع كلّ صباح (app/api/cron/emails) يناديها. القاعدة تختار شكون يوصلو وما تعاودش نفس التنبيه.
 */
export async function runSiteAlerts(now: Date = new Date()): Promise<{ missing: number; payDay: number }> {
  const today = tunisToday(now)
  const [missing, payDay] = await Promise.all([sb().rpc('notify_missing_site_reports', { p_day: addDays(today, -1) }), sb().rpc('notify_site_pay_day', { p_day: today })])
  return {
    missing: Number(missing.data ?? 0),
    payDay: Number(payDay.data ?? 0),
  }
}
