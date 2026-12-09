'use client'

import { btnGhost, btnGold, btnSmall } from '@/components/ui'

/**
 * زرّ سريع بجانب كلّ خدّام في «حساب آخر الجمعة»:
 * يختار الخدّام تلقائياً في نموذج التسجيل، يضبط النوع (أكونت ولّا خلاص)، يعبّي الباقي في حالة الخلاص،
 * وينزل بسلاسة إلى النموذج الجاهز للتأكيد بضغطة واحدة.
 */
export default function QuickWorkerMove({
  workerId,
  kind,
  amount,
  label,
  tone = 'ghost',
  wide = false,
}: {
  workerId: string
  kind: 'advance' | 'pay'
  amount?: number
  label: string
  tone?: 'ghost' | 'gold'
  /** A5 (07/12/2026): على بطاقة الهاتف الزرّين ياخذو العرض الكلّ، كبار للصبع */
  wide?: boolean
}) {
  const fill = () => {
    const workerEl = document.getElementById('rec-worker') as HTMLSelectElement | null
    const kindEl = document.getElementById('rec-kind') as HTMLSelectElement | null
    const amountEl = document.getElementById('rec-amount') as HTMLInputElement | null
    const section = document.getElementById('record')
    // the pay page folds the form behind one line (admin compact, 09/12): open it first
    if (section instanceof HTMLDetailsElement) section.open = true
    if (workerEl) {
      workerEl.value = workerId
      workerEl.dispatchEvent(new Event('change', { bubbles: true }))
    }
    if (kindEl) {
      kindEl.value = kind
      kindEl.dispatchEvent(new Event('change', { bubbles: true }))
    }
    if (amountEl) {
      amountEl.value = kind === 'pay' && amount !== undefined && amount > 0 ? String(amount).replace('.', ',') : ''
      amountEl.dispatchEvent(new Event('input', { bubbles: true }))
    }
    section?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    window.setTimeout(() => {
      if (kind === 'advance') {
        amountEl?.focus()
      } else {
        const submit = document.querySelector<HTMLButtonElement>('#record-form button[type="submit"]')
        submit?.focus()
      }
    }, 260)
  }

  return (
    <button type="button" onClick={fill} className={`${tone === 'gold' ? btnGold : btnGhost} ${wide ? 'min-h-11 flex-1' : `${btnSmall} min-h-10`}`}>
      {label}
    </button>
  )
}
