// HTML interface over the canvas: dialog, HUD, menus, battle panels.
// Hebrew text with vowel points renders far better in HTML than in canvas text.
import art from "../app/assets/art.json";
import { verseHTML, esc, isRef, gem } from "./verses.js";
import { sfx } from "./audio.js";
import { TYPE_HINT, CHART, MOVE_TYPES, HEART_TYPES } from "./rules/battle.js";

const root = () => document.getElementById("ui");
const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const TYPE_ICON = { "תוכחה": "⚖", "משל": "❦", "אות": "✦", "נחמה": "☼", "מעשה סמלי": "⌘", "תפילה": "☾" };
const TYPE_COLOR = { "תוכחה": "#e0794a", "משל": "#d8b45a", "אות": "#f0d070", "נחמה": "#8fc46a", "מעשה סמלי": "#b08ad8", "תפילה": "#7fb2d6" };
export { TYPE_ICON, TYPE_COLOR };

let sheetImg = null;
export function loadPortraits() {
  return new Promise((res) => { sheetImg = new Image(); sheetImg.onload = res; sheetImg.onerror = res; sheetImg.src = "assets/chars.png"; });
}
export function portrait(look, px = 64) {
  const c = document.createElement("canvas");
  c.width = px; c.height = px;
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  const row = art.looks.indexOf(look);
  // head and shoulders of the 16x24 down-facing frame
  if (sheetImg && row >= 0) g.drawImage(sheetImg, 0, row * 24, 16, 16, 0, 0, px, px);
  return c;
}

// ── input routing ──
let advance = null;       // function to call on confirm while a dialog is up
let escape = null;        // function to call on Escape for the top overlay
export const state = { busy: 0 };
const CONFIRM = new Set([" ", "Enter", "z", "Z", "ז"]);

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && escape) { e.preventDefault(); escape(); return; }
  const f = document.activeElement;
  const onButton = f && f.tagName === "BUTTON" && root().contains(f) && !f.disabled && f.offsetParent;
  if (CONFIRM.has(e.key) && !e.repeat && onButton && (!advance || f.closest(".choices"))) {
    e.preventDefault(); f.click(); return;
  }
  if (advance && CONFIRM.has(e.key) && !e.repeat) {
    e.preventDefault(); advance(); return;
  }
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) && state.busy) {
    const scope = root().querySelector(".overlay:last-of-type, .bt-menu, .dialog .choices") ?? root();
    const btns = [...scope.querySelectorAll(".btn:not([disabled])")].filter((b) => b.offsetParent);
    if (!btns.length) return;
    e.preventDefault();
    const i = btns.indexOf(document.activeElement);
    const grid = scope.querySelector(".moves, .timeline, .hall");
    const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").length : 1;
    let d = { ArrowUp: -cols, ArrowDown: cols, ArrowLeft: 1, ArrowRight: -1 }[e.key]; // RTL: left = next
    if (cols === 1 && (e.key === "ArrowLeft" || e.key === "ArrowRight")) d = e.key === "ArrowLeft" ? 1 : -1;
    const n = i < 0 ? 0 : Math.max(0, Math.min(btns.length - 1, i + d));
    btns[n].focus(); sfx.blip();
  }
});

function hold() { state.busy++; }
function release() { state.busy = Math.max(0, state.busy - 1); }

// ── dialog ──
let dialogEl = null;
function dialog() {
  if (!dialogEl) {
    dialogEl = el(`<div class="dialog panel hidden"><div class="portrait"></div><div class="speaker"></div><div class="say"></div><div class="extra"></div><div class="next">▼</div></div>`);
    dialogEl.addEventListener("click", (e) => { if (!e.target.closest("button") && advance) advance(); });
    root().appendChild(dialogEl);
  }
  return dialogEl;
}

/** Show one page of dialog. Resolves when the player presses confirm. */
export function say({ speaker = "", sub = "", text = "", ref = null, refs = [], look = null } = {}) {
  hold();
  const d = dialog();
  d.classList.remove("hidden");
  d.classList.toggle("has-portrait", !!look);
  d.querySelector(".portrait").replaceChildren(...(look ? [portrait(look, 96)] : []));
  d.querySelector(".speaker").innerHTML = speaker ? `${esc(speaker)}${sub ? `<small>${esc(sub)}</small>` : ""}` : "";
  d.querySelector(".speaker").classList.toggle("hidden", !speaker);
  const sayEl = d.querySelector(".say"), extra = d.querySelector(".extra");
  const allRefs = [...(ref ? [ref] : []), ...refs];
  extra.innerHTML = "";
  d.querySelector(".next").classList.remove("hidden");
  let shown = 0, full = text, typing = null;
  sayEl.textContent = "";
  sayEl.classList.toggle("hidden", !text);
  const finish = () => {
    clearInterval(typing); typing = null;
    sayEl.textContent = full;
    extra.innerHTML = allRefs.map(verseHTML).join("");
    extra.firstElementChild?.classList.add("fade-in");
  };
  if (text) {
    typing = setInterval(() => {
      shown += 2; sayEl.textContent = full.slice(0, shown);
      if (shown % 6 === 0) sfx.blip();
      if (shown >= full.length) finish();
    }, 22);
  } else finish();
  return new Promise((resolve) => {
    setTimeout(() => {
      advance = () => {
        if (typing) { finish(); return; }
        advance = null; sfx.select(); release();
        resolve();
      };
    }, 0);
  });
}

/** A sequence of pages; strings starting with @ are quoted verses. */
export async function sayAll(pages, defaults = {}) {
  for (const p of pages) {
    if (typeof p === "string") await say({ ...defaults, ...(isRef(p) ? { ref: p } : { text: p }) });
    else await say({ ...defaults, ...p });
  }
}

export function closeDialog() { dialog().classList.add("hidden"); }

/** Ask a question inside the dialog box. */
export function choose({ speaker = "", text = "", options = [], look = null }) {
  hold();
  const d = dialog();
  d.classList.remove("hidden");
  d.classList.toggle("has-portrait", !!look);
  d.querySelector(".portrait").replaceChildren(...(look ? [portrait(look, 96)] : []));
  d.querySelector(".speaker").textContent = speaker;
  d.querySelector(".speaker").classList.toggle("hidden", !speaker);
  d.querySelector(".say").textContent = text;
  d.querySelector(".say").classList.remove("hidden");
  d.querySelector(".next").classList.add("hidden");
  const box = el(`<div class="choices"></div>`);
  d.querySelector(".extra").replaceChildren(box);
  return new Promise((resolve) => {
    options.forEach((o, i) => {
      const b = el(`<button class="btn${i === 0 ? " gold" : ""}">${esc(o)}</button>`);
      b.onclick = () => { sfx.select(); release(); d.querySelector(".extra").innerHTML = ""; resolve(i); };
      box.appendChild(b);
    });
    setTimeout(() => box.firstElementChild?.focus(), 0);
  });
}

// ── toasts ──
export function toast(html) {
  let t = root().querySelector(".toasts");
  if (!t) { t = el(`<div class="toasts"></div>`); root().appendChild(t); }
  const n = el(`<div class="toast panel">${html}</div>`);
  t.appendChild(n);
  setTimeout(() => n.remove(), 3300);
}

// ── HUD ──
let hudEl = null;
export function hud(data) {
  if (!data) { hudEl?.remove(); hudEl = null; return; }
  if (!hudEl) {
    hudEl = el(`<div class="hud">
      <div class="box panel"><span class="ch"></span><span class="goal"></span></div>
      <div class="box panel">
        <div class="meter"><span>לב העם</span><div class="bar teshuva"><i></i></div><span class="num t"></span></div>
        <div class="meter"><span>רוח הנביא</span><div class="bar spirit"><i></i></div><span class="num s"></span></div>
        <div class="meter"><span>דרגה <b class="num lv"></b></span><div class="bar xp"><i></i></div><span class="num x"></span></div>
      </div></div>`);
    root().prepend(hudEl);
  }
  hudEl.querySelector(".ch").textContent = data.title;
  hudEl.querySelector(".goal").textContent = data.goal;
  const pct = (a, b) => `${Math.round((a / Math.max(1, b)) * 100)}%`;
  hudEl.querySelector(".teshuva i").style.width = pct(data.done, data.total);
  hudEl.querySelector(".t").textContent = `${data.done}/${data.total}`;
  hudEl.querySelector(".spirit i").style.width = pct(data.spirit, data.max);
  hudEl.querySelector(".s").textContent = `${data.spirit}/${data.max}`;
  hudEl.querySelector(".xp i").style.width = pct(data.xp, data.xpNext);
  hudEl.querySelector(".lv").textContent = data.level;
  hudEl.querySelector(".x").textContent = `${data.xp}/${data.xpNext}`;
}
export function hudVisible(v) { hudEl?.classList.toggle("hidden", !v); }

// ── overlays ──
function overlay(html, { onEscape } = {}) {
  hold();
  const o = el(`<div class="overlay fade-in">${html}</div>`);
  root().appendChild(o);
  const prevEsc = escape;
  escape = onEscape ? () => onEscape() : null;
  o.close = () => { o.remove(); escape = prevEsc; release(); };
  setTimeout(() => (o.querySelector(".btn.gold") ?? o.querySelector(".btn"))?.focus(), 0);
  return o;
}

export function title({ canContinue, onNew, onContinue, onHall, onHelp, onQuit }) {
  hold();
  const o = el(`<div class="title-wrap fade-in">
    <div class="logo">ה<span>נ</span>ביא</div>
    <div class="subtitle">ממשה ועד מלאכי: לדבר אל העם, ולהשיב את לבו</div>
    <div class="menu">
      ${canContinue ? `<button class="btn gold" data-a="cont">המשך מסע</button>` : ""}
      <button class="btn ${canContinue ? "" : "gold"}" data-a="new">מסע חדש</button>
      <button class="btn" data-a="hall">היכל הנביאים</button>
      <button class="btn" data-a="help">איך משחקים</button>
      ${onQuit ? `<button class="btn" data-a="quit">יציאה</button>` : ""}
    </div>
    <div class="foot">חצים או WASD להליכה · רווח לדבר · Esc לתפריט · M להשתקה</div>
  </div>`);
  root().appendChild(o);
  const map = { cont: onContinue, new: onNew, hall: onHall, help: onHelp, quit: onQuit };
  o.querySelectorAll("button").forEach((b) => (b.onclick = () => { sfx.select(); map[b.dataset.a]?.(o); }));
  o.close = () => { o.remove(); release(); };
  setTimeout(() => o.querySelector(".btn")?.focus(), 0);
  return o;
}

export function confirmBox(text, yes = "כן", no = "לא") {
  return new Promise((resolve) => {
    const o = overlay(`<div class="sheet panel" style="width:auto;max-width:90cqh">
      <p class="lead">${esc(text)}</p>
      <div class="row"><button class="btn gold" data-v="1">${esc(yes)}</button><button class="btn" data-v="0">${esc(no)}</button></div></div>`,
    { onEscape: () => { o.close(); resolve(false); } });
    o.querySelectorAll("button").forEach((b) => (b.onclick = () => { sfx.select(); o.close(); resolve(b.dataset.v === "1"); }));
  });
}

export function help() {
  return new Promise((resolve) => {
    const rows = MOVE_TYPES.map((t) => `<p><b style="color:${TYPE_COLOR[t]}">${TYPE_ICON[t]} ${t}</b>: ${TYPE_HINT[t]}</p>`).join("");
    const o = overlay(`<div class="sheet panel"><h2>איך משחקים</h2><div class="scroll lead">
      <p>אתה הנביא. בכל פרק אתה הולך בין אנשי הדור, מדבר איתם ומנסה להשיב את לבם לה'.</p>
      <p><b>הליכה:</b> חצים או WASD. <b>דיבור:</b> רווח או Enter מול דמות. <b>תפריט:</b> Esc.</p>
      <p><b>✦ נביאים</b> שתפגוש בדרך יספרו לך את סיפורם, ילמדו אותך פסוק חדש או ייתנו לך ברכה. כולם נכנסים להיכל הנביאים.</p>
      <p><b>! אנשי העם</b> מחכים לשיחה. בשיחה אתה אומר פסוק, והם עונים בטענות שלהם, שרבות מהן לקוחות מהתנ"ך. כל לב קשה בדרך אחרת: גאווה, פחד, ייאוש, חמדנות, אדישות, ספקנות או עבודה זרה. בחר את הפסוק שמתאים ללב.</p>
      ${rows}
      <p><b>רוח הנביא</b> יורדת כשהטענות פוגעות בך. הבאר מחדשת את הרוח ושומרת את המשחק.</p>
      <p>כשכל העם בפרק שב, השער נפתח ואפשר לגשת אל המלך או אל ראש החוגגים.</p></div>
      <div class="row"><button class="btn gold">הבנתי</button></div></div>`, { onEscape: () => { o.close(); resolve(); } });
    o.querySelector("button").onclick = () => { sfx.select(); o.close(); resolve(); };
  });
}

export function typeChart() {
  return new Promise((resolve) => {
    const head = HEART_TYPES.map((h) => `<th>${h}</th>`).join("");
    const body = MOVE_TYPES.filter((t) => t !== "תפילה").map((t) => `<tr><th style="color:${TYPE_COLOR[t]}">${TYPE_ICON[t]} ${t}</th>${HEART_TYPES.map((h) => {
      const m = CHART[t][h] ?? 1;
      return `<td class="${m > 1 ? "x2" : m < 1 ? "x05" : ""}">${m > 1 ? "▲ חזק" : m < 1 ? "▼ חלש" : "·"}</td>`;
    }).join("")}</tr>`).join("");
    const o = overlay(`<div class="sheet panel"><h2>איזה פסוק לאיזה לב?</h2>
      <p class="muted">שורה: סוג הדברים שאתה אומר. עמודה: מה מקשה את לב השומע.</p>
      <div class="scroll"><table class="typechart"><tr><th></th>${head}</tr>${body}</table>
      <p class="muted">תפילה לא מכוונת אל השומע. היא מחזקת את רוח הנביא.</p></div>
      <div class="row"><button class="btn gold">סגור</button></div></div>`, { onEscape: () => { o.close(); resolve(); } });
    o.querySelector("button").onclick = () => { sfx.select(); o.close(); resolve(); };
  });
}

export function timeline({ chapters, save, onPick, onBack }) {
  const o = overlay(`<div class="sheet panel" style="width:min(100%,170cqh)">
    <span class="eyebrow">ציר הזמן</span><h2>ממשה ועד חגי: בחר את הדור</h2>
    <div class="timeline"></div>
    <p class="muted" style="font-size:2.2cqh">נביאים בהיכל: <b class="num">${save.hall.length}</b> מתוך 51 · דרגה ${save.level}</p>
    <div class="row"><button class="btn" data-a="back">חזרה</button></div></div>`, { onEscape: () => { o.close(); onBack(); } });
  const tl = o.querySelector(".timeline");
  chapters.forEach((c, i) => {
    const st = save.chapters[c.id];
    const locked = i >= save.unlocked;
    const b = el(`<button class="btn node${locked ? " locked" : ""}${st?.done ? " done" : ""}" ${locked ? "disabled" : ""}>
      <span class="nm">${c.player === "moshe" ? "משה" : ""}</span><span class="tt"></span><span class="st"></span></button>`);
    b.prepend(portrait(c.player, 64));
    b.querySelector(".nm").textContent = { moshe: "משה", shmuel: "שמואל", natan: "נתן", eliyahu: "אליהו", amos: "עמוס", yeshayahu: "ישעיהו", yirmiyahu: "ירמיהו", yechezkel: "יחזקאל", chaggai: "חגי" }[c.player];
    b.querySelector(".tt").textContent = `${gem(i + 1)}. ${c.title}`;
    b.querySelector(".st").textContent = locked ? "נעול" : st?.done ? "הושלם ✓" : st ? "בדרך" : "חדש";
    b.title = `${c.place} · ${c.era}`;
    b.onclick = () => { sfx.select(); o.close(); onPick(c.id); };
    tl.appendChild(b);
  });
  o.querySelector('[data-a="back"]').onclick = () => { sfx.select(); o.close(); onBack(); };
  setTimeout(() => {
    const next = [...tl.querySelectorAll(".node:not(.locked):not(.done)")][0] ?? tl.querySelector(".node:not(.locked)");
    next?.focus();
  }, 0);
}

export function hall({ entries, met, chapters, onClose }) {
  const o = overlay(`<div class="sheet panel" style="width:min(100%,170cqh);height:100%">
    <div class="row" style="justify-content:space-between"><div><span class="eyebrow">היכל הנביאים</span><h2>${met.length} מתוך ${entries.length} נביאים ונביאות</h2></div>
    <button class="btn" data-a="close">סגור</button></div>
    <p class="muted" style="font-size:2cqh;margin:0">לפי רשימת חז"ל במסכת מגילה (יד ע"א), כפי שמנה אותה רש"י, ממשה ועד מלאכי.</p>
    <div class="scroll"><div class="detail-slot"></div><div class="hall"></div></div></div>`, { onEscape: () => { o.close(); onClose(); } });
  const grid = o.querySelector(".hall"), slot = o.querySelector(".detail-slot");
  const chName = Object.fromEntries(chapters.map((c, i) => [c.id, `${gem(i + 1)}. ${c.title}`]));
  entries.forEach((p) => {
    const known = met.includes(p.id);
    const b = el(`<button class="btn pcard${known ? "" : " locked"}"><span class="nm"></span><span class="muted" style="font-size:1.6cqh"></span></button>`);
    b.prepend(known ? portrait(p.id, 56) : Object.assign(document.createElement("canvas"), { width: 56, height: 56 }));
    b.querySelector(".nm").textContent = known ? p.name : "???";
    b.querySelector(".muted").textContent = known ? p.title : `פרק ${chName[p.ch]}`;
    b.onclick = () => {
      sfx.select();
      if (!known) { slot.innerHTML = `<p class="lead muted">את הנביא הזה תפגוש בפרק ${chName[p.ch]}.</p>`; return; }
      slot.innerHTML = `<div class="detail panel" style="padding:2cqh"><div class="pic"></div><div style="display:flex;flex-direction:column;gap:1cqh">
        <span class="eyebrow">${esc(p.title)} · פרק ${chName[p.ch]}</span><h2 style="font-size:4cqh">${esc(p.name)}</h2><p class="lead" style="margin:0">${esc(p.bio)}</p>${verseHTML(p.ref)}</div></div>`;
      slot.querySelector(".pic").appendChild(portrait(p.id, 96));
      o.querySelector(".scroll").scrollTop = 0;
    };
    grid.appendChild(b);
  });
  o.querySelector('[data-a="close"]').onclick = () => { sfx.select(); o.close(); onClose(); };
}

export function narration({ eyebrow = "", heading = "", lines = [], refs = [], button = "המשך" }) {
  return new Promise((resolve) => {
    const o = overlay(`<div class="sheet panel" style="width:min(100%,120cqh)">
      ${eyebrow ? `<span class="eyebrow">${esc(eyebrow)}</span>` : ""}${heading ? `<h2>${esc(heading)}</h2>` : ""}
      <div class="scroll">${lines.map((l) => `<p class="lead" style="margin:0">${esc(l)}</p>`).join("")}${refs.map(verseHTML).join("")}</div>
      <div class="row"><button class="btn gold">${esc(button)}</button></div></div>`);
    o.querySelector("button").onclick = () => { sfx.select(); o.close(); resolve(); };
  });
}

export function pauseMenu({ onResume, onMoves, onHall, onChart, onTimeline, onMute, muted }) {
  const o = overlay(`<div class="sheet panel" style="width:60cqh">
    <h2>הפסקה</h2>
    <div class="menu" style="min-width:0">
      <button class="btn gold" data-a="resume">חזרה למסע</button>
      <button class="btn" data-a="moves">הפסוקים שלי</button>
      <button class="btn" data-a="chart">איזה פסוק לאיזה לב?</button>
      <button class="btn" data-a="hall">היכל הנביאים</button>
      <button class="btn" data-a="mute">${muted ? "הפעל צלילים" : "השתק צלילים"}</button>
      <button class="btn" data-a="timeline">לציר הזמן</button>
    </div></div>`, { onEscape: () => { o.close(); onResume(); } });
  const map = { resume: onResume, moves: onMoves, hall: onHall, chart: onChart, timeline: onTimeline, mute: onMute };
  o.querySelectorAll("button").forEach((b) => (b.onclick = () => { sfx.select(); o.close(); map[b.dataset.a](); }));
}

export function movesSheet(moves) {
  return new Promise((resolve) => {
    const o = overlay(`<div class="sheet panel"><h2>הפסוקים שלי</h2><div class="scroll">${moves.map((m) => `
      <div class="panel" style="padding:1.4cqh 2cqh;display:flex;flex-direction:column;gap:0.8cqh">
        <div class="row" style="justify-content:space-between"><b style="font-size:2.8cqh">${esc(m.name)}</b>
        <span class="tag" style="color:${TYPE_COLOR[m.type]}">${TYPE_ICON[m.type]} ${m.type}${m.type === "תפילה" ? ` · ${m.uses} פעמים בשיחה` : ` · כוח ${m.power}`}</span></div>
        ${verseHTML(m.ref)}</div>`).join("")}</div>
      <div class="row"><button class="btn gold">סגור</button></div></div>`, { onEscape: () => { o.close(); resolve(); } });
    o.querySelector(".row:last-child button").onclick = () => { sfx.select(); o.close(); resolve(); };
  });
}

// ── battle panels ──
let bt = null;
export function battleOpen({ foe, player }) {
  bt = el(`<div class="battle-ui">
    <div class="bt-top">
      <div class="bt-card panel"><div class="row" style="justify-content:space-between"><span class="nm"></span><span class="tag foe-type" style="color:var(--heart)"></span></div>
        <div class="meter" style="grid-template-columns:auto 1fr auto"><span>קשיות הלב</span><div class="bar heart"><i></i></div><span class="num fh"></span></div></div>
      <div class="bt-card panel"><div class="row" style="justify-content:space-between"><span class="nm pn"></span><span class="tag" style="color:var(--spirit)">דרגה <span class="num lv"></span></span></div>
        <div class="meter" style="grid-template-columns:auto 1fr auto"><span>רוח הנביא</span><div class="bar spirit"><i></i></div><span class="num ph"></span></div></div>
    </div>
    <div class="bt-menu panel hidden"><div class="moves"></div><div class="side">
      <button class="btn" data-a="chart">איזה פסוק לאיזה לב?</button>
      <button class="btn" data-a="flee">לסגת ולחזור אחר כך</button></div></div>
  </div>`);
  root().appendChild(bt);
  bt.querySelector(".bt-top .bt-card .nm").textContent = foe.name;
  bt.querySelector(".foe-type").textContent = `לב: ${foe.type}`;
  bt.querySelector(".pn").textContent = player.name;
  hold();
}
export function battleUpdate(b) {
  if (!bt) return;
  bt.querySelector(".heart i").style.width = `${(b.foe.hpNow / b.foe.hp) * 100}%`;
  bt.querySelector(".fh").textContent = `${b.foe.hpNow}/${b.foe.hp}`;
  bt.querySelector(".spirit i").style.width = `${(b.player.hp / b.player.max) * 100}%`;
  bt.querySelector(".ph").textContent = `${b.player.hp}/${b.player.max}`;
  bt.querySelector(".lv").textContent = b.player.level;
}
export function battleClose() { bt?.remove(); bt = null; closeDialog(); release(); }

/** Let the player pick a verse. learned: map "moveType|heartType" -> multiplier already discovered. */
export function battleMenu({ moves, b, learned }) {
  const menu = bt.querySelector(".bt-menu");
  const box = menu.querySelector(".moves");
  closeDialog();
  menu.classList.remove("hidden");
  box.innerHTML = "";
  return new Promise((resolve) => {
    const done = (v) => { menu.classList.add("hidden"); resolve(v); };
    for (const m of moves) {
      const left = m.uses ? m.uses - (b.player.uses[m.id] ?? 0) : null;
      const k = learned[`${m.type}|${b.foe.type}`];
      const hint = m.type === "תפילה" ? `<span class="hint-up">מחזק רוח · נשארו ${left}</span>` : k > 1 ? `<span class="hint-up">▲ נוגע בלב</span>` : k < 1 ? `<span class="hint-down">▼ מקשה את הלב</span>` : k === 1 ? `<span class="muted">· רגיל</span>` : `<span class="muted">?</span>`;
      const btn = el(`<button class="btn move" ${left === 0 ? "disabled" : ""}><span class="mn"></span><span class="mt"><span style="color:${TYPE_COLOR[m.type]}">${TYPE_ICON[m.type]} ${m.type}</span>${hint}</span></button>`);
      btn.querySelector(".mn").textContent = m.name;
      btn.onclick = () => { sfx.select(); done(m.id); };
      box.appendChild(btn);
    }
    menu.querySelector('[data-a="chart"]').onclick = () => { sfx.select(); done("chart"); };
    menu.querySelector('[data-a="flee"]').onclick = () => { sfx.select(); done("flee"); };
    setTimeout(() => box.querySelector(".btn:not([disabled])")?.focus(), 0);
  });
}
