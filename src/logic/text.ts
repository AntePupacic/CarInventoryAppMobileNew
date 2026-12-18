/**
 * Pomoćne funkcije za tekst (bez ovisnosti o React Nativeu, pa se mogu testirati u Nodeu).
 */

const ACCENTS: Record<string, string> = {
  č: 'c', ć: 'c', đ: 'd', š: 's', ž: 'z', á: 'a', à: 'a', â: 'a', ä: 'a', ã: 'a', å: 'a', é: 'e', è: 'e', ê: 'e', ë: 'e',
  í: 'i', ì: 'i', î: 'i', ï: 'i', ó: 'o', ò: 'o', ô: 'o', ö: 'o', õ: 'o', ø: 'o', ú: 'u', ù: 'u', û: 'u', ü: 'u',
  ý: 'y', ÿ: 'y', ñ: 'n', ç: 'c', ł: 'l', ř: 'r', ě: 'e', ů: 'u', ť: 't', ď: 'd', ň: 'n', ő: 'o', ű: 'u', ß: 'ss',
};

/** Mala slova bez dijakritika (č→c, š→s, ž→z, đ→d…) – za pretragu. */
export function fold(s: unknown): string {
  if (s === null || s === undefined) return '';
  return String(s).toLowerCase().replace(/[^\x00-\x7f]/g, (ch) => ACCENTS[ch] ?? ch);
}

/** Kataloški/OE broj bez razmaka, crtica, točaka i kosih crta, velikim slovima. */
export function strip(s: unknown): string {
  return String(s ?? '').replace(/[\s\-./]/g, '').toUpperCase();
}

/** SQL izraz koji radi isto što i strip() nad stupcem. */
export const NORM_SQL = (col: string) => `UPPER(REPLACE(REPLACE(REPLACE(REPLACE(${col},' ',''),'-',''),'.',''),'/',''))`;

/** Riječi upita (najviše 10). */
export function tokens(q: string): string[] {
  return q.trim().split(/\s+/).filter(Boolean).slice(0, 10);
}

const ROMAN = /\s+(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)$/;
/** Obitelj modela bez generacije/oznake, npr. "Golf VII (5G1)" → "Golf". */
export const modelFamily = (name: string) => name.replace(/\s*\(.*\)\s*$/, '').replace(ROMAN, '').trim();

const collator = new Intl.Collator('hr', { numeric: true, sensitivity: 'base' });
export const compareHr = (a: string, b: string) => collator.compare(a, b);

/** Sortiranje modela: po obitelji modela, zatim kronološki. */
export function sortModels<T extends { name: string; year_from: number | null }>(rows: T[]): T[] {
  return rows.sort((a, b) => compareHr(modelFamily(a.name), modelFamily(b.name))
    || (a.year_from || 0) - (b.year_from || 0) || compareHr(a.name, b.name));
}

export const toInt = (v: unknown): number | null =>
  (v === null || v === undefined || v === '' ? null : parseInt(String(v), 10) || null);
export const toNum = (v: unknown): number =>
  (v === null || v === undefined || v === '' ? 0 : Number(String(v).replace(',', '.')) || 0);

// ---------- prikaz ----------
const money = new Intl.NumberFormat('hr-HR', { style: 'currency', currency: 'EUR' });
const num = new Intl.NumberFormat('hr-HR');
export const fmtMoney = (v: unknown) => money.format(Number(v) || 0);
export const fmtNum = (v: unknown) => num.format(Number(v) || 0);
export const fmtDelta = (d: number) => `${d > 0 ? '+' : ''}${fmtNum(d)}`;

/** "2026-12-11 14:05:33" → "11.12.2026. 14:05" */
export function fmtDateTime(s: string | null | undefined): string {
  const [d, t = ''] = String(s || '').split(' ');
  const [y, m, day] = d.split('-');
  return y && m ? `${day}.${m}.${y}. ${t.slice(0, 5)}`.trim() : '';
}

export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** "2026-12-11" → "11.12.2026." */
export const fmtDate = (s: string) => {
  const [y, m, d] = s.split('-');
  return y && m && d ? `${d}.${m}.${y}.` : s;
};

export const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};
export const partsWord = (n: number) => plural(n, 'dio', 'dijela', 'dijelova');
