/**
 * The server's number and code rules as `pattern` attributes (manager 09/12, catalogue sweep finding 2): the browser stops
 * the common mistakes before the form leaves the page, so nothing typed is lost, and <FieldMessages> says what is wrong
 * under the box, in the server's own words. Each rule accepts what the server's parser accepts, no more and no less
 * (pinned against the parsers in tests/input-rules-0912.test.ts); the server still checks everything, and keeps the
 * ceilings (MAX_AMOUNT, a ratio's 100 000) to itself: nobody types those by mistake.
 * The browser anchors a `pattern` itself and compiles it with the `v` flag.
 */

/** the digits parseDecimal reads: Latin, Arabic-Indic (an Arabic phone keypad: ٢٧٫٥) and Persian */
const D = '[0-9٠-٩۰-۹]'
const NON_ZERO = '[1-9١-٩۱-۹]'
const ZERO = '[0٠۰]'
const SEP = '[.,٫]'
/** digits, with spaces anywhere («4 350»): parseDecimal drops every space */
const DIGITS = `(?:${D}\\s*)+`

/** an amount parseDecimal reads, zero included (the work item prices): «29,500», «4 350», «٢٧٫٥» */
export const AMOUNT_RULE = `\\s*${DIGITS}(?:${SEP}\\s*${DIGITS})?`

/** an amount above zero (rates, conversion factors): «0,5» yes, «0» and «0,000» no */
export const POSITIVE_RULE =
  `\\s*(?:(?:${D}\\s*)*${NON_ZERO}\\s*(?:${D}\\s*)*(?:${SEP}\\s*${DIGITS})?` +
  `|(?:${ZERO}\\s*)+${SEP}\\s*(?:${D}\\s*)*${NON_ZERO}\\s*(?:${D}\\s*)*)`

/** a ratio parseRatio reads (lib/estimate-ratios.ts): Latin digits, one comma or point, zero included */
export const RATIO_RULE = '\\s*(?:[0-9]\\s*)+(?:[.,]\\s*(?:[0-9]\\s*)+)?'

/** a code (CODE_PATTERN, lib/form.ts): «gros-oeuvre» */
export const CODE_RULE = '[a-z0-9]+(?:-[a-z0-9]+)*'

/**
 * a French name the code can be made from (slugify, lib/form.ts): at least one Latin letter or digit, French accents
 * included («Équipe» → «equipe»). Only where the code comes from the name: a name in Arabic letters leaves it empty.
 */
export const NAME_FR_RULE = '[\\s\\S]*[A-Za-z0-9À-ÅÇ-ÏÑ-ÖÙ-Ýà-åç-ïñ-öù-ýÿŒœÆæ][\\s\\S]*'

/** a work item number (WORK_ITEM_CODE, lib/work-items.ts): «7.1», «A-2» */
export const WORK_ITEM_CODE_RULE = '[A-Za-z0-9]+(?:[.\\-][A-Za-z0-9]+)*'

/**
 * an e-mail address the server keeps (ADDRESS, lib/email-senders.ts cleanRoleEmail): a dot after the «@». The browser's
 * own e-mail check lets «nom@allabina» through, and the server then refused the whole form (manager 09/12, settings C)
 */
export const EMAIL_RULE = '[^@\\s<>]+@[^@\\s<>]+\\.[^@\\s<>]+'
