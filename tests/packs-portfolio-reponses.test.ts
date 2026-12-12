import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { architectCan, isMissionOpen, MISSION_KINDS, MISSION_STATUSES, teamCan } from '@/lib/missions'
import {
  articlePhotoAllowance,
  catalogAllowance,
  cleanArchitectRoles,
  collectionAllowance,
  packFits,
  packFitsAudience,
  portfolioProjectAllowance,
  projectPhotoAllowance,
  refProjectAllowance,
} from '@/lib/partners'

const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270330090000_packs_portfolio_reponses.sql')

describe('المرحلة 1 — الباكات، ملفّ الأعمال، كاتالوغ المزوّد، والردود الأربعة', () => {
  it('فصل باقات المزوّدين عن باقات المعماريين وسعاتها الجديدة', () => {
    const supplierPack = { trades: null, audience: 'supplier' as const, is_free: false, max_catalogs: 5, max_article_photos: 6, max_ref_projects: 10 }
    const architectPack = { trades: null, audience: 'architect' as const, is_free: true, max_collections: 2, max_projects: 6, max_project_photos: 8 }

    expect(packFits(supplierPack, 'menuiserie')).toBe(true)
    expect(packFits(supplierPack, 'architecte')).toBe(false)
    expect(packFits(architectPack, 'architecte')).toBe(true)
    expect(packFits(architectPack, 'architecteinterieur')).toBe(true)
    expect(packFits(architectPack, 'menuiserie')).toBe(false)

    expect(packFitsAudience(supplierPack, 'catalogue')).toBe(true)
    expect(packFitsAudience(supplierPack, 'architect')).toBe(false)
    expect(packFitsAudience(architectPack, 'architect')).toBe(true)
    expect(packFitsAudience(architectPack, 'interior')).toBe(true)
    expect(packFitsAudience(architectPack, 'catalogue')).toBe(false)

    expect(catalogAllowance(supplierPack)).toBe(5)
    expect(articlePhotoAllowance(supplierPack)).toBe(6)
    expect(refProjectAllowance(supplierPack)).toBe(10)
    expect(collectionAllowance(architectPack)).toBe(2)
    expect(portfolioProjectAllowance(architectPack)).toBe(6)
    expect(projectPhotoAllowance(architectPack)).toBe(8)
  })

  it('أدوار المعماري في المشروع تنظّف المدخلات وتحافظ على الترتيب', () => {
    expect(cleanArchitectRoles(['suivi', 'avant_projet', 'inconnu', 'suivi'])).toEqual(['avant_projet', 'suivi'])
  })

  it('مسار مهمّة المعماري يدعم طلب المعطيات والقبول المبدئي والعرض والاعتذار', () => {
    expect(MISSION_STATUSES).toContain('clarification')
    expect(MISSION_STATUSES).toContain('provisional')
    expect(MISSION_KINDS).toContain('avant_projet')
    expect(MISSION_KINDS).toContain('design_interieur')

    for (const st of ['sent', 'clarification', 'provisional', 'offered']) {
      expect(architectCan(st, 'clarify'), st).toBe(true)
      expect(architectCan(st, 'provisional'), st).toBe(true)
      expect(architectCan(st, 'offer'), st).toBe(true)
      expect(architectCan(st, 'decline'), st).toBe(true)
      expect(isMissionOpen(st), st).toBe(true)
    }
    expect(teamCan('clarification', 'reply')).toBe(true)
    expect(teamCan('provisional', 'cancel')).toBe(true)
    expect(teamCan('done', 'reply')).toBe(false)
  })

  it('الترحيل: RLS مفعّل على الجداول الجديدة، السعات المرجعية مضبوطة، والصلاحيات مسحوبة من anon/authenticated', () => {
    for (const table of ['architect_collections', 'supplier_catalogs', 'partner_projects', 'rfq_messages', 'mission_messages']) {
      expect(SQL).toContain(`create table if not exists ${table}`)
      expect(SQL).toContain(`alter table ${table} enable row level security;`)
    }
    expect(SQL).toContain("where code = 'essentiel'")
    expect(SQL).toContain('max_articles = 25')
    expect(SQL).toContain('max_catalogs = 2')
    expect(SQL).toContain('max_ref_projects = 3')
    expect(SQL).toContain('max_articles = 120')
    expect(SQL).toContain('max_catalogs = 5')
    expect(SQL).toContain('max_article_photos = 6')
    expect(SQL).toContain('max_ref_projects = 10')
    expect(SQL).toContain('max_catalogs = 12')
    expect(SQL).toContain('max_article_photos = 10')
    expect(SQL).toContain('max_ref_projects = 25')
    expect(SQL).toContain("'architect-free'")
    expect(SQL).toContain("'architect-studio'")
    expect(SQL).toContain("'architect-bureau'")
    expect(SQL).toContain('revoke all on all tables in schema public from anon, authenticated;')
  })

  it('الواجهات الجديدة: الردود الأربعة على طلب المزوّد، توجيه الطلب لبديل، وملفّ أعمال المعماري', () => {
    const rfqPage = read('app/[locale]/fournisseur/(portal)/demandes/[id]/page.tsx')
    expect(rfqPage).toContain('submitQuoteAction')
    expect(rfqPage).toContain('requestRfqDetailsAction')
    expect(rfqPage).toContain('declineRfqAction')
    expect(rfqPage).toContain('name="response_kind" value="alternative"')

    const adminRfq = read('app/[locale]/admin/achats/[id]/page.tsx')
    expect(adminRfq).toContain('addAlternativeSupplierAction')
    expect(adminRfq).toContain('replyRfqMessageAction')

    const portfolio = read('app/[locale]/fournisseur/(portal)/portfolio/page.tsx')
    expect(portfolio).toContain('createCollectionAction')
    expect(portfolio).toContain('createPartnerProjectAction')
    expect(portfolio).toContain('ARCHITECT_ROLES')

    for (const k of ['quote', 'details', 'alternative', 'declined'] as const) {
      expect(ar.nav.rfqResponses[k]).toBeTruthy()
      expect(fr.nav.rfqResponses[k]).toBeTruthy()
    }
  })

  it('المرحلة 2 — ربط المعماري واللقاءات بملفّ المشروع + إدخال عرض المزوّد في الديفي + العروض الثابتة', () => {
    const sql2 = read('supabase/migrations/20270331090000_phase2_projet_devis_lien.sql')
    expect(sql2).toContain('add column if not exists architect_id uuid references suppliers')
    expect(sql2).toContain('add column if not exists devis_version_id uuid references estimate_versions')
    expect(sql2).toContain("'supplier_quote'")
    expect(sql2).toContain('revoke all on all tables in schema public from anon, authenticated;')

    expect(read('app/[locale]/admin/projets/[id]/page.tsx')).toContain('id="file-architect"')
    expect(read('app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx')).toContain('requestArchitectMeetingAction')
    expect(read('app/[locale]/admin/achats/[id]/page.tsx')).toContain('importQuoteToDevisAction')
    // the owner's new limits (12/12/2026): 5 / 10 catalogues
    expect(read('public/presentations/fournisseurs.html')).toContain('5 catalogues · 25 produits')
    expect(read('public/presentations/fournisseurs.html')).toContain('10 catalogues · 120 produits')
    // owner's pack rules (10/12): Premium = catalogues, products and photos unlimited
    expect(read('public/presentations/fournisseurs.html')).toContain('Catalogues et produits illimités')
    expect(read('public/presentations/architectes.html')).toContain('Profil gratuit')
    expect(read('public/presentations/architectes.html')).toContain('Studio Al Labina')
  })
})
