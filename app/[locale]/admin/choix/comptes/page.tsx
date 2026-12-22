import { Empty, Field, FormActions, FormGrid, Input, Notice, PageHead, Pill, Sheet, SheetButton, Submit, Table } from '@/components/admin/kit'
import { createHouseAccountAction, setHousePasswordAction, setHouseStatusAction, setTeamProductsAction } from '@/lib/actions/house-accounts'
import { requireStaff } from '@/lib/auth'
import { PASSWORD_MIN } from '@/lib/citizens'
import { formatNumber, ltr } from '@/lib/format'
import { getHouseAccounts } from '@/lib/house-queries'
import { pick } from '@/components/ds/parts'
import { getDict, toLocale } from '@/lib/i18n'

const title = (locale: 'ar' | 'fr'): string => pick(locale)('كونتوات المنتوجات', 'Comptes produits')

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: title(toLocale((await params).locale)) }
}

/**
 * كونتوات المنتوجات متاع الإدارة (سيف، 22/12/2026): المدير يعمل الكونت ويعطيه لواحد من الخدّامة، يبدّل كلمة السرّ كي
 * يعطيه لواحد آخر، ويوقّفو. منتوجاتهم باسم «اللَّبنة»، بلا حدّ وبلا باك، وتستنّى المصادقة في /admin/choix.
 */
export default async function HouseAccountsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; open?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  await requireStaff(locale, 'users.manage')
  const t = getDict(locale)
  const L = pick(locale)
  const v = t.v4admin
  const accounts = await getHouseAccounts()
  const page = `/${locale}/admin/choix/comptes`
  const inSheet = !!sp.err && (sp.open === 'new' || accounts.some((a) => sp.open === `pw-${a.user_id}`))
  const refused = <Notice err={sp.err} t={t} />
  const passwordHint = L(`${PASSWORD_MIN} حروف على الأقلّ`, `${PASSWORD_MIN} caractères au minimum`)

  return (
    <>
      <PageHead
        title={title(locale)}
        sub={L('يهبّطو المنتوجات باسم «اللَّبنة»، بلا حدّ وبلا باك', 'Ils ajoutent les produits au nom d’Al Labina, sans limite et sans pack')}
        back={{ href: `/${locale}/admin/choix`, label: t.choices.adminTitle }}
        action={
          <SheetButton target="new" id="new-house-account" className="ak-btn ak-btn--primary">
            {L('كونت جديد', 'Nouveau compte')}
          </SheetButton>
        }
      />
      {!inSheet && <Notice ok={sp.ok} err={sp.err} t={t} />}

      <Table
        caption={title(locale)}
        actionsLabel={v.more}
        empty={<Empty ai="key" title={L('ما فمّا حتى كونت', 'Aucun compte')} />}
        cols={[
          { key: 'name', label: L('الاسم', 'Nom'), phone: 'title' },
          { key: 'phone', label: L('رقم الدخول', 'Numéro de connexion'), num: true },
          { key: 'entered', label: L('المنتوجات', 'Produits'), num: true },
          { key: 'pending', label: L('تستنّى المصادقة', 'En attente'), num: true },
          { key: 'status', label: L('الحالة', 'État') },
        ]}
        rows={accounts.map((a) => ({
          key: a.user_id,
          tone: a.status === 'active' ? undefined : ('dim' as const),
          cells: {
            name: a.staff ? (
              <>
                {a.full_name} <Pill tone="info">{L('من الفريق', 'Équipe')}</Pill>
              </>
            ) : (
              a.full_name
            ),
            phone: a.phone ? ltr(a.phone) : '—',
            entered: formatNumber(a.entered),
            pending: formatNumber(a.pending),
            status: <Pill tone={a.status === 'active' ? 'ok' : 'bad'}>{a.status === 'active' ? L('يخدم', 'Actif') : L('موقوف', 'Suspendu')}</Pill>,
          },
          actions: a.staff ? (
            // حساب الفريق متاعو: كلمة السرّ والتوقيف في صفحة الفريق، هنا يتنحّى الباب برك
            <form action={setTeamProductsAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="user_id" value={a.user_id} />
              <input type="hidden" name="to" value="off" />
              <input type="hidden" name="from" value="comptes" />
              <Submit kind="line" size="sm">
                {L('سكّرهالو', 'Lui fermer')}
              </Submit>
            </form>
          ) : (
            <>
              <SheetButton target={`pw-${a.user_id}`} className="ak-btn ak-btn--line ak-btn--sm">
                {L('بدّل كلمة السرّ', 'Changer le mot de passe')}
              </SheetButton>
              <form action={setHouseStatusAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="user_id" value={a.user_id} />
                <input type="hidden" name="to" value={a.status === 'active' ? 'suspended' : 'active'} />
                <Submit kind="line" size="sm">
                  {a.status === 'active' ? L('وقّف', 'Suspendre') : L('رجّع', 'Réactiver')}
                </Submit>
              </form>
            </>
          ),
        }))}
      />

      <Sheet id="new" title={L('كونت جديد', 'Nouveau compte')} closeLabel={v.close} defaultOpen={sp.open === 'new'} closeHref={sp.open === 'new' ? page : undefined} notice={inSheet ? refused : undefined}>
        <form action={createHouseAccountAction}>
          <input type="hidden" name="locale" value={locale} />
          <FormGrid>
            <Field label={L('اسم الخدّام', 'Nom de la personne')} htmlFor="house-name" wide>
              <Input id="house-name" name="full_name" required minLength={2} maxLength={120} autoComplete="off" />
            </Field>
            <Field label={L('رقم الهاتف (يدخل بيه)', 'Téléphone (pour se connecter)')} htmlFor="house-phone">
              <Input id="house-phone" name="phone" required inputMode="tel" dir="ltr" maxLength={16} autoComplete="off" />
            </Field>
            <Field label={L('كلمة السرّ', 'Mot de passe')} hint={passwordHint} htmlFor="house-password">
              <Input id="house-password" name="password" type="password" required minLength={PASSWORD_MIN} maxLength={72} dir="ltr" autoComplete="new-password" />
            </Field>
          </FormGrid>
          <FormActions>
            <Submit>{L('اعمل الكونت', 'Créer le compte')}</Submit>
          </FormActions>
        </form>
      </Sheet>

      {accounts.filter((a) => !a.staff).map((a) => {
        const id = `pw-${a.user_id}`
        const open = sp.open === id
        return (
          <Sheet key={id} id={id} title={L('كلمة سرّ جديدة', 'Nouveau mot de passe')} kicker={a.full_name} closeLabel={v.close} defaultOpen={open} closeHref={open ? page : undefined} notice={open && inSheet ? refused : undefined}>
            <form action={setHousePasswordAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="user_id" value={a.user_id} />
              <FormGrid>
                <Field label={L('كلمة السرّ الجديدة', 'Nouveau mot de passe')} hint={`${passwordHint}. ${L('اللي داخل بالقديمة يخرج.', 'Les appareils connectés seront déconnectés.')}`} htmlFor={`${id}-input`} wide>
                  <Input id={`${id}-input`} name="password" type="password" required minLength={PASSWORD_MIN} maxLength={72} dir="ltr" autoComplete="new-password" />
                </Field>
              </FormGrid>
              <FormActions>
                <Submit>{L('سجّل', 'Enregistrer')}</Submit>
              </FormActions>
            </form>
          </Sheet>
        )
      })}
    </>
  )
}
