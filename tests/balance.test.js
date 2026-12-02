// Plays every chapter in order with a sensible policy (pick the verse that fits the listener,
// pray when spirit runs low) and checks the persuasion battles stay inside the pacing targets:
// a regular listener opens in 2-5 verses, a boss in 4-10, and the player can win from full spirit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHAPTERS } from "../src/content/chapters.js";
import { MOVES } from "../src/content/moves.js";
import { FOES } from "../src/content/foes.js";
import { createBattle, playerAct, foeAct, multiplier, maxSpirit, power } from "../src/rules/battle.js";
import { newSave, gainXp, XP } from "../src/rules/progress.js";

function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
}

function fight(save, moveIds, foe, seed, policy = "smart") {
  const max = maxSpirit(save.level, save.bonusHp);
  const rng = seeded(seed);
  const b = createBattle({ player: { level: save.level, hp: max, max, pow: save.bonusPow }, foe, rng });
  let verses = 0;
  while (!b.over && verses < 40) {
    const moves = moveIds.map((id) => MOVES[id]);
    let pick;
    const prayers = moves.filter((m) => m.type === "תפילה" && (b.player.uses[m.id] ?? 0) < m.uses);
    if (policy === "smart" && b.player.hp < b.player.max * 0.35 && prayers.length) pick = prayers[0];
    else if (policy === "smart") pick = moves.filter((m) => m.type !== "תפילה").sort((a, c) => c.power * multiplier(c.type, foe.type) - a.power * multiplier(a.type, foe.type))[0];
    else pick = moves.filter((m) => m.type !== "תפילה")[Math.floor(rng() * (moves.length - prayers.length))] ?? moves[0];
    const ev = playerAct(b, pick);
    if (ev.kind === "speak") verses++;
    if (!b.over) foeAct(b);
  }
  return { result: b.over, verses, hpLeft: b.player.hp, max };
}

test("pacing across all nine chapters", () => {
  const save = newSave();
  const rows = [], problems = [];
  for (const ch of CHAPTERS) {
    const moves = [...ch.moves];
    const startLevel = save.level;
    // meet prophets first (their gifts help), then the people, then the boss
    for (const n of ch.npcs.filter((n) => n.kind === "prophet")) {
      gainXp(save, XP.prophet);
      if (n.gift?.move) moves.push(n.gift.move);
      save.bonusHp += n.gift?.hp ?? 0;
      save.bonusPow += n.gift?.pow ?? 0;
    }
    for (const n of [...ch.npcs.filter((n) => n.kind === "sinner"), ch.npcs.find((n) => n.kind === "boss")]) {
      const foe = FOES[n.foe];
      const runs = [1, 2, 3, 4, 5].map((s) => fight(save, moves, foe, s));
      const worst = Math.max(...runs.map((r) => r.verses));
      const best = Math.min(...runs.map((r) => r.verses));
      rows.push(`${ch.id.padEnd(13)} L${save.level} ${foe.name.padEnd(24)} hp${foe.hp} verses ${best}-${worst} spirit left ${Math.min(...runs.map((r) => r.hpLeft))}/${runs[0].max}`);
      const losses = runs.filter((r) => r.result !== "won").length;
      if (losses) problems.push(`${ch.id}/${foe.id} lost ${losses}/5 at level ${save.level}`);
      const [lo, hi] = foe.boss ? [4, 10] : [2, 5];
      if (!(best >= lo && worst <= hi)) problems.push(`${ch.id}/${foe.id}: ${best}-${worst} verses, target ${lo}-${hi}`);
      gainXp(save, foe.boss ? XP.boss : XP.sinner);
      if (n.gift?.move) moves.push(n.gift.move);
    }
    rows.push(`   → ${ch.id} done: level ${startLevel} → ${save.level}, moves ${moves.length}, power x${power(save.level, save.bonusPow).toFixed(2)}`);
  }
  console.log(rows.join("\n"));
  assert.deepEqual(problems, []);
});

test("a careless player can lose to a boss (choices matter)", () => {
  const save = { ...newSave(), level: 3 };
  const ch = CHAPTERS[0];
  const lost = [1, 2, 3, 4, 5, 6, 7, 8].some((s) => fight(save, ["uvacharta"], FOES.rosh_hachogegim, s, "smart").result === "lost");
  assert.ok(lost, "using only a weak-type verse against the boss should sometimes fail");
  assert.ok(ch);
});
