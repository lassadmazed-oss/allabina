-- Premium unlimited (owner 10/12/2026: «PACK 299: catalog and post images UNLIMITED»): its photos, catalogue
-- articles, catalogues and article photos become NULL = no limit.
--
-- APPLY ONLY AFTER THE CODE THAT READS NULL AS UNLIMITED IS LIVE (lib/pack-limits.ts, commit d422444a and after).
-- The code before it reads a NULL limit as 0 (`slice(0, Math.max(0, x.max_photos ?? 0))` on the home and /partenaires,
-- `pack.max_photos > 0` elsewhere): the premium partners' galleries would vanish. Live order (manager 10/12/2026):
-- 20270417090000_packs_bienvenue_illimite_agences.sql (the columns may take NULL) → the code → this file.
update packs
   set max_photos = null, max_articles = null, max_catalogs = null, max_article_photos = null
 where code = 'premium';
