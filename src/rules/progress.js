// Player progression and save state. No Phaser here.
import { maxSpirit } from "./battle.js";

export const XP = { sinner: 25, boss: 60, prophet: 10 };

export function xpToNext(level) {
  return 40 + 20 * level;
}

export function newSave() {
  return {
    v: 1,
    level: 1,
    xp: 0,
    bonusHp: 0,
    bonusPow: 0,
    hall: [],        // ids of prophets met
    chapters: {},    // id -> { repented: [], met: [], done: false, moves: [] }
    unlocked: 1      // number of chapters open on the timeline
  };
}

export function chapterState(save, id) {
  return (save.chapters[id] ??= { repented: [], met: [], done: false, moves: [] });
}

/** Adds xp, returns the number of levels gained. */
export function gainXp(save, amount) {
  save.xp += amount;
  let gained = 0;
  while (save.xp >= xpToNext(save.level)) {
    save.xp -= xpToNext(save.level);
    save.level++;
    gained++;
  }
  return gained;
}

export function spiritMax(save) {
  return maxSpirit(save.level, save.bonusHp);
}

export function meetProphet(save, chapterId, prophetId) {
  const ch = chapterState(save, chapterId);
  const first = !ch.met.includes(prophetId);
  if (first) ch.met.push(prophetId);
  if (!save.hall.includes(prophetId)) save.hall.push(prophetId);
  return first;
}

export function repent(save, chapterId, npcId) {
  const ch = chapterState(save, chapterId);
  if (!ch.repented.includes(npcId)) ch.repented.push(npcId);
}

export function completeChapter(save, index, id) {
  chapterState(save, id).done = true;
  save.unlocked = Math.max(save.unlocked, index + 2);
}

const KEY = "hanavi-save-v1";
export function load(storage) {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    return s && s.v === 1 ? { ...newSave(), ...s } : null;
  } catch {
    return null;
  }
}
export function persist(storage, save) {
  try {
    storage?.setItem(KEY, JSON.stringify(save));
  } catch { /* storage unavailable: play continues without saving */ }
}
