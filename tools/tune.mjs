// Sets every listener's hp/atk from the player's expected strength at that point in the game:
// hp = best expected verse damage x target verses; atk = a share of the player's max spirit.
// Run: node tools/tune.mjs  (rewrites the numbers in src/content/foes.js)
import { readFileSync, writeFileSync } from "node:fs";
import { CHAPTERS } from "../src/content/chapters.js";
import { MOVES } from "../src/content/moves.js";
import { FOES } from "../src/content/foes.js";
import { multiplier, maxSpirit, power } from "../src/rules/battle.js";
import { newSave, gainXp, XP } from "../src/rules/progress.js";

const TARGET = { sinner: 3.2, boss: 6.5 }; // verses with the best-fitting move
const ATK = { sinner: 0.13, boss: 0.15 };  // share of max spirit per objection

const save = newSave();
const out = {};
for (const ch of CHAPTERS) {
  const moves = [...ch.moves];
  for (const n of ch.npcs.filter((n) => n.kind === "prophet")) {
    gainXp(save, XP.prophet);
    if (n.gift?.move) moves.push(n.gift.move);
    save.bonusHp += n.gift?.hp ?? 0;
    save.bonusPow += n.gift?.pow ?? 0;
  }
  for (const n of [...ch.npcs.filter((n) => n.kind === "sinner"), ch.npcs.find((n) => n.kind === "boss")]) {
    const foe = FOES[n.foe], kind = foe.boss ? "boss" : "sinner";
    const best = Math.max(...moves.map((id) => MOVES[id]).filter((m) => m.type !== "תפילה")
      .map((m) => m.power * multiplier(m.type, foe.type)));
    const hit = best * power(save.level, save.bonusPow);
    const max = maxSpirit(save.level, save.bonusHp);
    out[foe.id] = { hp: Math.round(hit * TARGET[kind]), atk: Math.max(4, Math.round(max * ATK[kind])) };
    gainXp(save, foe.boss ? XP.boss : XP.sinner);
    if (n.gift?.move) moves.push(n.gift.move);
  }
}

let src = readFileSync(new URL("../src/content/foes.js", import.meta.url), "utf8");
for (const [id, { hp, atk }] of Object.entries(out)) {
  const re = new RegExp(`(\\n  ${id}: \\{[^]*?hp: )\\d+(, atk: )\\d+`);
  if (!re.test(src)) throw new Error("no stats for " + id);
  src = src.replace(re, `$1${hp}$2${atk}`);
}
// objections with their own power scale with atk
writeFileSync(new URL("../src/content/foes.js", import.meta.url), src);
console.log(Object.entries(out).map(([k, v]) => `${k}: hp ${v.hp} atk ${v.atk}`).join("\n"));
