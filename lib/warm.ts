import 'server-only'
import { sb } from '@/lib/supabase'

/**
 * رحلة صغيرة للقاعدة كلّ خمس دقايق (app/api/cron/warm، 03/12/2026): الخادم يقعد قايم والاتّصال بالقاعدة محلول،
 * فأوّل ضغطة بعد ما حدّ ما حلّ الموقع ما تستنّاش قرابة ثانيتين ونصف. ما تقرا حتّى سطر: عدد برك، وما يرجعش.
 */
export async function warmUp(): Promise<void> {
  await sb().from('roles').select('code', { count: 'exact', head: true })
}
