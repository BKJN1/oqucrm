/**
 * i18n consistency checker.  Run: npx tsx scripts/i18n-check.ts   (npm run i18n:check)
 *
 *  A) messages/<locale>/<ns>.json: keys missing per locale, ru === kk values (untranslated Kazakh),
 *     Kazakh values with no Kazakh-specific letters that look Russian.
 *  B) static scan of src/**: t("literal") keys vs. en messages (dynamic keys listed, unchecked).
 *  C) likely hard-coded UI strings in JSX (text nodes, placeholder/title/aria-label/label/alt props, toast calls).
 *
 * Exit code 1 when any problem (A, B or C) is found.
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { locales, namespaces } from "../src/i18n/routing";

const ROOT = path.resolve(__dirname, "..");
const MSG = path.join(ROOT, "messages");
const SRC = path.join(ROOT, "src");

/* ------------------------------ allowlists ------------------------------ */

/** Values that may legitimately be identical in ru and kk (brands, abbreviations, units, tokens). */
const SAME_RU_KK_OK = new Set([
  "OquCRM", "Telegram", "WhatsApp", "Instagram", "Kaspi", "Kaspi.kz", "Email", "E-mail", "AI", "CSV", "PDF", "API",
  "Kaspi Pay", "Kaspi QR", "QR", "ID", "SMS", "Excel", "IBAN", "IIN", "ИИН", "BIN", "URL", "Admin", "Demo", "N/A",
]);
/** Dotted key paths (ns.path) exempt from the ru==kk check, with reason. */
const SAME_RU_KK_KEYS = new Set<string>([
  // Loanwords / terms spelled identically in standard Kazakh and Russian:
  "admin.colors.indigo", "ai.ask.queries.conversion_rate", "ai.ask.columns.course", "ai.days.sat", "ai.days.wed", "ai.extract.fields.budget_kzt",
  "ai.extract.fields.contact_phone", "ai.extract.fields.course", "ai.meta", "ai.tagDemo", "auth.roleManager",
  "common.phone", "common.profile", "contacts.groupsTab.course", "contacts.tag", "deals.course", "enums.channel.web",
  "enums.contactStatus.lead", "enums.paymentMethod.card", "enums.role.manager", "enums.source.website", "groups.course",
  "inbox.admin.bot", "inbox.admin.webhook", "inbox.contact.phone", "settings.profile",
  "deals.sort.keys.contact", "deals.sort.keys.course", "search.pageSynonyms.settings",
  // Weekday abbreviation: Wednesday (Сәрсенбі) is "Ср" in Kazakh too; the other six abbreviations already differ.
  "admin.autoReply.days.3",
  // Language names are shown in their own language (endonyms):
  "enums.language.kk", "enums.language.ru",
]);
/** Strings allowed in JSX as-is (brand, symbols with letters, technical). */
const JSX_TEXT_OK = new Set(["OquCRM", "Oqu", "CRM", "Telegram", "WhatsApp", "Instagram", "Kaspi", "Kaspi.kz", "AI", "KZT", "₸", "ID", "CSV", "PDF", "EN", "RU", "KK", "KZ", "Esc"]);
/** file (relative, posix) -> reason; whole file skipped by the hard-coded scan. */
const JSX_FILE_ALLOW: Record<string, string> = {
  "src/components/ui/pagination.tsx": "unused shadcn component (not imported anywhere); would need i18n before use",
  "src/components/ui/breadcrumb.tsx": "unused shadcn component (not imported anywhere); would need i18n before use",
};
const UI_PROPS = new Set(["placeholder", "title", "aria-label", "label", "alt", "description", "aria-description"]);

/* ------------------------------- helpers -------------------------------- */

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };
const problems = { missing: 0, sameRuKk: 0, kkRussian: 0, unknownKey: 0, hardcoded: 0 };

function flatten(obj: Json, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  if (obj && typeof obj === "object" && !Array.isArray(obj)) {
    for (const [k, v] of Object.entries(obj)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  } else if (Array.isArray(obj)) {
    obj.forEach((v, i) => flatten(v, `${prefix}.${i}`, out));
  } else {
    out[prefix] = String(obj);
  }
  return out;
}

const LETTER = /[A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]/;
const KK_ONLY = /[ӘәҒғҚқҢңӨөҰұҮүҺһІі]/;
const rel = (f: string) => path.relative(ROOT, f).split(path.sep).join("/");

function stripPlaceholders(s: string): string {
  return s.replace(/\{[^}]*\}/g, "").replace(/<[^>]+>/g, "").trim();
}

/* ------------------------------ A) messages ----------------------------- */

const flat: Record<string, Record<string, string>> = {}; // locale -> "ns.key" -> value
for (const loc of locales) {
  flat[loc] = {};
  for (const ns of namespaces) {
    const file = path.join(MSG, loc, `${ns}.json`);
    if (!fs.existsSync(file)) {
      console.log(`[A] MISSING FILE ${rel(file)}`);
      problems.missing++;
      continue;
    }
    const data = JSON.parse(fs.readFileSync(file, "utf8")) as Json;
    for (const [k, v] of Object.entries(flatten(data))) flat[loc][`${ns}.${k}`] = v;
  }
}
const allKeys = new Set<string>();
for (const loc of locales) for (const k of Object.keys(flat[loc])) allKeys.add(k);

console.log("== A) message files ==");
for (const k of [...allKeys].sort()) {
  const miss = locales.filter((l) => !(k in flat[l]));
  if (miss.length) {
    console.log(`[A] missing in ${miss.join(",")}: ${k}`);
    problems.missing++;
  }
}
for (const k of [...allKeys].sort()) {
  const ru = flat.ru[k];
  const kk = flat.kk[k];
  if (ru === undefined || kk === undefined) continue;
  const stripped = stripPlaceholders(ru);
  if (ru === kk && LETTER.test(stripped) && !SAME_RU_KK_OK.has(ru.trim()) && !SAME_RU_KK_KEYS.has(k)) {
    // pure-latin identical (brand-like single token) is fine
    if (/^[A-Za-z0-9 .\-_/+&@#%:,'"()]+$/.test(stripped) && !/[А-Яа-я]/.test(stripped)) continue;
    console.log(`[A] ru == kk (untranslated?): ${k} = ${JSON.stringify(ru)}`);
    problems.sameRuKk++;
  }
}
// Kazakh values that contain Cyrillic text but zero Kazakh-specific letters and equal ru ignoring case => covered above.
// Extra heuristic: Kazakh values containing Russian-only letters (ё щ ъ) and no Kazakh letters are suspicious.
for (const [k, v] of Object.entries(flat.kk)) {
  const s = stripPlaceholders(v);
  if (s.length >= 12 && /[ёщъЁЩЪ]/.test(s) && !KK_ONLY.test(s) && flat.ru[k] !== v) {
    console.log(`[A] kk has no Kazakh letters (Russian?): ${k} = ${JSON.stringify(v)}`);
    problems.kkRussian++;
  }
}

/* ---------------------- B) used keys vs. en messages -------------------- */

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name) && !/\.d\.ts$/.test(e.name)) out.push(p);
  }
  return out;
}
const files = walk(SRC);

const enKeys = new Set(Object.keys(flat.en));
/** a key path "a.b" is valid if exact leaf exists; a namespace prefix with children is "group" (valid only for has/raw). */
const enPrefixes = new Set<string>();
for (const k of enKeys) {
  const parts = k.split(".");
  for (let i = 1; i < parts.length; i++) enPrefixes.add(parts.slice(0, i).join("."));
}
/** ICU plural/select keys? en leaf only. */

const dynamic: string[] = [];
let checkedCount = 0;

function literalText(n: ts.Node): string | undefined {
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
  return undefined;
}

function nsFromInit(init: ts.Expression): string | null | undefined {
  // returns namespace string, null for "no namespace", undefined when not a translations call
  let e: ts.Expression = init;
  if (ts.isAwaitExpression(e)) e = e.expression;
  if (!ts.isCallExpression(e)) return undefined;
  const callee = e.expression;
  if (!ts.isIdentifier(callee)) return undefined;
  if (callee.text !== "useTranslations" && callee.text !== "getTranslations") return undefined;
  const arg = e.arguments[0];
  if (!arg) return null;
  const lit = literalText(arg);
  if (lit !== undefined) return lit;
  if (ts.isObjectLiteralExpression(arg)) {
    for (const p of arg.properties) {
      if (ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && p.name.text === "namespace") {
        const l = literalText(p.initializer);
        return l !== undefined ? l : undefined;
      }
    }
    return null;
  }
  return undefined;
}

function resolveBinding(node: ts.Node, name: string): string | null | undefined {
  let cur: ts.Node | undefined = node.parent;
  while (cur) {
    let stmts: readonly ts.Statement[] | undefined;
    if (ts.isBlock(cur) || ts.isSourceFile(cur) || ts.isModuleBlock(cur)) stmts = cur.statements;
    if (stmts) {
      for (const s of stmts) {
        if (!ts.isVariableStatement(s)) continue;
        for (const d of s.declarationList.declarations) {
          if (ts.isIdentifier(d.name) && d.name.text === name && d.initializer) {
            const ns = nsFromInit(d.initializer);
            if (ns !== undefined) return ns;
          }
        }
      }
    }
    cur = cur.parent;
  }
  return undefined;
}

function checkKey(file: string, line: number, ns: string | null, key: string, kind: string) {
  const full = ns ? `${ns}.${key}` : key;
  checkedCount++;
  if (enKeys.has(full)) return;
  // plural/select ICU live inside a single string, so no extra leaf. Group prefix OK for has/raw only.
  if ((kind === "has" || kind === "raw") && enPrefixes.has(full)) return;
  console.log(`[B] ${rel(file)}:${line} unknown key "${full}" (en)`);
  problems.unknownKey++;
}

/* ------------------------ C) hard-coded UI strings ---------------------- */

const hard: string[] = [];
function looksLikeUiText(s: string): boolean {
  const t = s.replace(/\s+/g, " ").trim();
  if (!t || !LETTER.test(t)) return false;
  if (JSX_TEXT_OK.has(t)) return false;
  if (/^https?:\/\//.test(t) || /^[\w.+-]+@[\w.-]+$/.test(t)) return false;
  if (/^[\w./:#?&=%@-]+$/.test(t) && !/\s/.test(t) && /^[a-z0-9_./:#?&=%@-]+$/.test(t)) return false; // ids/paths/classes-like lowercase token
  if (/^[a-z]+(-[a-z0-9]+)+$/.test(t)) return false; // kebab
  if (/^[a-z]+([A-Z][a-z0-9]*)+$/.test(t)) return false; // camelCase identifier
  if (/^[A-Z0-9_]+$/.test(t)) return false; // CONSTANT
  if (/^[a-z_,]+$/.test(t)) return false; // CSV header / snake_case list
  if (/^[A-Z_]+$/.test(t.replace(/[\d\s\p{P}\p{S}]/gu, ""))) return false; // keycaps, phone masks, env names
  if (stripPlaceholders(t).length === 0) return false;
  return true;
}

for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const lineOf = (n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
  const skipHard = !!JSX_FILE_ALLOW[rel(file)];

  const visit = (n: ts.Node) => {
    // ---- B: t("key") usages
    if (ts.isCallExpression(n)) {
      let name: string | undefined;
      let kind = "call";
      const callee = n.expression;
      if (ts.isIdentifier(callee)) name = callee.text;
      else if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) && ["rich", "raw", "markup", "has"].includes(callee.name.text)) {
        name = callee.expression.text;
        kind = callee.name.text;
      }
      if (name && n.arguments.length > 0) {
        const ns = resolveBinding(n, name);
        if (ns !== undefined) {
          const arg = n.arguments[0];
          const lit = literalText(arg);
          if (lit !== undefined) checkKey(file, lineOf(n), ns, lit, kind);
          else if (ts.isTemplateExpression(arg) || ts.isIdentifier(arg) || ts.isPropertyAccessExpression(arg) || ts.isConditionalExpression(arg) || ts.isBinaryExpression(arg) || ts.isElementAccessExpression(arg) || ts.isAsExpression(arg)) {
            // handle simple conditional of two literals
            if (ts.isConditionalExpression(arg) && literalText(arg.whenTrue) !== undefined && literalText(arg.whenFalse) !== undefined) {
              checkKey(file, lineOf(n), ns, literalText(arg.whenTrue)!, kind);
              checkKey(file, lineOf(n), ns, literalText(arg.whenFalse)!, kind);
            } else {
              dynamic.push(`${rel(file)}:${lineOf(n)} ${name}(${arg.getText(sf).replace(/\s+/g, " ").slice(0, 70)}) [ns=${ns ?? "-"}]`);
            }
          }
        }
      }
      // toast("literal") / toast.error("literal")
      if (!skipHard && file.endsWith(".tsx")) {
        const c = n.expression;
        const isToast = (ts.isIdentifier(c) && c.text === "toast") || (ts.isPropertyAccessExpression(c) && ts.isIdentifier(c.expression) && c.expression.text === "toast");
        if (isToast && n.arguments[0]) {
          const lit = literalText(n.arguments[0]);
          if (lit !== undefined && looksLikeUiText(lit)) hard.push(`${rel(file)}:${lineOf(n)} toast: ${JSON.stringify(lit)}`);
        }
      }
    }

    if (!skipHard && file.endsWith(".tsx")) {
      // ---- C: JSX text
      if (ts.isJsxText(n)) {
        const raw = n.text;
        if (looksLikeUiText(raw)) hard.push(`${rel(file)}:${lineOf(n)} text: ${JSON.stringify(raw.replace(/\s+/g, " ").trim())}`);
      }
      // string literal as a JSX child expression: {"Foo"}
      if (ts.isJsxExpression(n) && n.expression && !ts.isJsxAttribute(n.parent)) {
        const lit = literalText(n.expression);
        if (lit !== undefined && looksLikeUiText(lit)) hard.push(`${rel(file)}:${lineOf(n)} text: ${JSON.stringify(lit)}`);
      }
      // ---- C: UI props
      if (ts.isJsxAttribute(n) && ts.isIdentifier(n.name) && UI_PROPS.has(n.name.text) && n.initializer) {
        let lit: string | undefined;
        if (ts.isStringLiteral(n.initializer)) lit = n.initializer.text;
        else if (ts.isJsxExpression(n.initializer) && n.initializer.expression) lit = literalText(n.initializer.expression);
        if (lit !== undefined && looksLikeUiText(lit)) hard.push(`${rel(file)}:${lineOf(n)} ${n.name.text}=${JSON.stringify(lit)}`);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}

console.log("== B) code keys vs en messages ==");
console.log(`checked ${checkedCount} literal keys`);
if (dynamic.length) {
  console.log(`-- dynamic, unchecked (${dynamic.length}) --`);
  for (const d of dynamic) console.log(`[B-dyn] ${d}`);
}

console.log("== C) likely hard-coded UI strings ==");
for (const h of hard) {
  console.log(`[C] ${h}`);
  problems.hardcoded++;
}

console.log("== summary ==");
console.log(JSON.stringify(problems));
const total = Object.values(problems).reduce((a, b) => a + b, 0);
process.exit(total ? 1 : 0);
