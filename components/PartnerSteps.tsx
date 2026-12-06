import Link from 'next/link'
import { Card, btnGhost, btnGold, btnSmall } from '@/components/ui'
import type { Dict, Locale } from '@/lib/i18n'
import { getRunningPack } from '@/lib/partner-queries'
import { partnerSlug } from '@/lib/partners'
import { sb } from '@/lib/supabase'
import Icon from '@/components/Icon'

/**
 * «طريقك للظهور» — أين وصل الشريك، وما الخطوة التالية.
 *
 * الطريق أربع خطوات (تفعيل الحساب، الصفحة، الباك، الظهور) وكان الشريك يسلكها بلا خريطة:
 * من سجّل ولم يعرف ما بعد التسجيل ضاع. البطاقة تختفي متى اكتمل الكلّ بباكٍ مدفوع.
 */
export default async function PartnerSteps({ supplierId, status, locale, t }: { supplierId: string; status: string | null; locale: Locale; t: Dict }) {
  const p = t.partners
  const base = `/${locale}/fournisseur`
  const [{ data: supplier }, { count: photos }, running] = await Promise.all([
    sb().from('suppliers').select('ref, presentation, requested_pack').eq('id', supplierId).maybeSingle(),
    sb().from('partner_media').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId).is('article_id', null).eq('is_logo', false),
    getRunningPack(supplierId),
  ])

  const active = status === 'active'
  const pageReady = ((supplier?.presentation as string | null) ?? '').trim().length >= 10 && (photos ?? 0) >= 1
  const paid = !!running && !running.is_free
  const asked = !!supplier?.requested_pack
  const visible = active && !!running
  if (active && pageReady && paid) return null

  const steps: { done: boolean; label: string; href?: string; cta?: string }[] = [
    { done: active, label: active ? p.stepAccount : p.stepAccountWait },
    { done: pageReady, label: pageReady ? p.stepPage : p.stepPageTodo, href: `${base}/vitrine`, cta: p.stepGo },
    { done: paid, label: paid ? p.stepPack : asked ? p.stepPackAsked : running?.is_free ? `${p.freeYours} ${p.freeUpgrade}` : p.stepPackTodo, href: asked ? undefined : `${base}/abonnement`, cta: p.stepPackTodo },
    { done: visible, label: visible ? p.stepVisible : p.stepVisibleTodo, href: visible && supplier ? `/${locale}/partenaires/${partnerSlug(supplier.ref as string)}` : undefined, cta: p.viewPage },
  ]

  const firstTodo = steps.findIndex((s) => !s.done && Boolean(s.href))

  return (
    <Card title={p.stepsTitle} className="mb-6">
      <ol id="partner-steps" className="grid gap-2">
        {steps.map((step, index) => {
          const isNext = index === firstTodo
          return (
            <li
              key={index}
              className={`flex flex-wrap items-center gap-3 rounded-xl px-3 py-2 text-sm ${
                isNext ? 'border border-gold-light bg-gold-soft/70' : ''
              }`}
            >
              <span
                aria-hidden="true"
                className={`num grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                  step.done ? 'bg-ok text-white' : isNext ? 'bg-brand text-gold-light' : 'border border-line-strong bg-surface text-muted'
                }`}
              >
                {step.done ? <Icon name="check" className="size-4" /> : index + 1}
              </span>
              <span className={`min-w-0 flex-1 ${step.done ? 'text-ink-soft' : 'font-semibold text-ink'}`}>{step.label}</span>
              {step.href && (!step.done || index === 3) && (
                <Link href={step.href} className={`${isNext ? btnGold : btnGhost} ${btnSmall}`}>
                  {step.cta}
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </Card>
  )
}
