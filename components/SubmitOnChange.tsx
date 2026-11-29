'use client'

/**
 * قائمة اختيار تبعث نموذجها كي تتبدّل (شطر الأشغال في «حضّر الديفي»، الماكيت 29/11/2026: القائمة وحدها، بلا زرّ).
 * بلا جافاسكريبت: زرّ «بدّل» مخفي يقعد للقارئ الصوتي وللوحة المفاتيح.
 */
export default function SubmitOnChange({
  id,
  name,
  defaultValue,
  label,
  submitLabel,
  children,
  className = '',
}: {
  id: string
  name: string
  defaultValue: string
  label: string
  submitLabel: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <>
      <select
        id={id}
        name={name}
        defaultValue={defaultValue}
        required
        aria-label={label}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className={className}
      >
        {children}
      </select>
      <button type="submit" className="sr-only focus:not-sr-only">
        {submitLabel}
      </button>
    </>
  )
}
