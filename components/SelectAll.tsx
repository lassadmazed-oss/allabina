'use client'

/**
 * «علّم الكلّ» لخانات تابعة لاستمارة (attribute `form`): التوزيع في قائمة الـCRM. بلا جافاسكريبت، الخانات
 * تتعلّم وحدة بوحدة كيف العادة.
 */
export default function SelectAll({ form, name, label }: { form: string; name: string; label: string }) {
  return (
    <label className="inline-flex items-center gap-2 text-sm text-ink-soft">
      <input
        type="checkbox"
        onChange={(e) => {
          for (const box of document.querySelectorAll<HTMLInputElement>(`input[type="checkbox"][form="${form}"][name="${name}"]`)) box.checked = e.target.checked
        }}
        className="size-4"
      />
      {label}
    </label>
  )
}
