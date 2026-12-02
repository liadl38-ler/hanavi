// Shared game state: the save file plus the running chapter.
import { newSave, load, persist, chapterState, spiritMax } from "./rules/progress.js";
import { CHAPTERS } from "./content/chapters.js";

const storage = (() => { try { return window.localStorage; } catch { return null; } })();

export const G = {
  save: load(storage) ?? newSave(),
  chapter: null,      // chapter definition
  spirit: 0,          // current spirit in this chapter
  muted: false,
  settings: { music: 0.5, sfx: 0.7 }
};

export function hasSave() {
  return !!load(storage);
}

export function saveNow() {
  persist(storage, G.save);
}

export function resetSave() {
  G.save = newSave();
  saveNow();
}

export function enterChapter(id) {
  G.chapter = CHAPTERS.find((c) => c.id === id);
  const st = chapterState(G.save, id);
  if (!st.moves.length) st.moves = [...G.chapter.moves];
  if (!G.save.hall.includes(G.chapter.player)) G.save.hall.push(G.chapter.player);
  G.spirit = spiritMax(G.save);
  saveNow();
  return st;
}

export function chapterProgress() {
  const ch = G.chapter, st = chapterState(G.save, ch.id);
  const sinners = ch.npcs.filter((n) => n.kind === "sinner");
  const done = sinners.filter((n) => st.repented.includes(n.id)).length;
  const bossDone = st.repented.includes(ch.npcs.find((n) => n.kind === "boss").id);
  return { st, sinners: sinners.length, done, gateOpen: done === sinners.length, bossDone };
}
