import { VERSES } from "./generated/verses.js";

export function gem(n) {
  const ones = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"];
  const tens = ["", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ"];
  const hund = ["", "ק", "ר", "ש", "ת"];
  let s = "";
  if (n >= 100) { s += hund[Math.floor(n / 100)]; n %= 100; }
  if (n === 15) return s + "טו";
  if (n === 16) return s + "טז";
  return s + tens[Math.floor(n / 10)] + ones[n % 10];
}

export const isRef = (x) => typeof x === "string" && x.startsWith("@");

export function verse(ref) {
  return VERSES[ref.slice(1)];
}

export function cite(ref) {
  const v = verse(ref);
  return v ? `${v.he} ${gem(v.c)}, ${gem(v.v)}` : "";
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export { esc };

export function verseHTML(ref) {
  const v = verse(ref);
  if (!v) return "";
  return `<blockquote class="verse"><p>${esc(v.t)}</p><cite>${cite(ref)}</cite></blockquote>`;
}
