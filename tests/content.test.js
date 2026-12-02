import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHAPTERS } from "../src/content/chapters.js";
import { MOVES } from "../src/content/moves.js";
import { FOES } from "../src/content/foes.js";
import { HALL, HALL_BY_ID } from "../src/content/hall.js";
import { VERSES } from "../src/generated/verses.js";
import { MOVE_TYPES, HEART_TYPES } from "../src/rules/battle.js";

const art = JSON.parse(readFileSync(new URL("../app/assets/art.json", import.meta.url)));
const SOLID = new Set(art.solid);
const W = 36, H = 22;

const refOk = (r) => !r || !r.startsWith("@") || VERSES[r.slice(1)];

for (const ch of CHAPTERS) {
  test(`map ${ch.id} is ${W}x${H}`, () => {
    assert.equal(ch.map.length, H, `${ch.id} rows`);
    ch.map.forEach((row, y) => assert.equal(row.length, W, `${ch.id} row ${y} has ${row.length}: "${row}"`));
  });

  test(`map ${ch.id}: npcs stand on open ground, reachable, boss only through the gate`, () => {
    const at = (x, y) => ch.map[y]?.[x] ?? "#";
    const start = (() => { for (let y = 0; y < H; y++) { const x = ch.map[y].indexOf("S"); if (x >= 0) return [x, y]; } })();
    assert.ok(start, "has S");
    const occupied = new Set(ch.npcs.map((n) => `${n.x},${n.y}`));
    const flood = (gateOpen) => {
      const seen = new Set([start.join(",")]), q = [start];
      while (q.length) {
        const [x, y] = q.shift();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy, k = `${nx},${ny}`, t = at(nx, ny);
          if (seen.has(k) || nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          if (t === "G" ? !gateOpen : SOLID.has(t)) continue;
          if (occupied.has(k)) continue;
          seen.add(k); q.push([nx, ny]);
        }
      }
      return seen;
    };
    const closed = flood(false), open = flood(true);
    const adjacent = (set, n) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => set.has(`${n.x + dx},${n.y + dy}`));
    for (const n of ch.npcs) {
      assert.ok(!SOLID.has(at(n.x, n.y)) && at(n.x, n.y) !== "G", `${ch.id}/${n.id} stands on "${at(n.x, n.y)}" at ${n.x},${n.y}`);
      if (n.kind === "boss") {
        assert.ok(!adjacent(closed, n), `${ch.id}: boss ${n.id} reachable without the gate`);
        assert.ok(adjacent(open, n), `${ch.id}: boss ${n.id} unreachable with the gate open`);
      } else {
        assert.ok(adjacent(closed, n), `${ch.id}: ${n.id} at ${n.x},${n.y} unreachable`);
      }
    }
    assert.ok(ch.map.some((r) => r.includes("W")), `${ch.id} has a well`);
    const wellReachable = [...ch.map.entries()].some(([y, r]) => [...r].some((c, x) => c === "W" && adjacent(closed, { x, y })));
    assert.ok(wellReachable, `${ch.id}: well unreachable`);
  });

  test(`chapter ${ch.id}: references resolve`, () => {
    assert.ok(art.looks.includes(ch.player), ch.player);
    assert.ok(HALL_BY_ID[ch.player], `player ${ch.player} in hall`);
    ch.moves.forEach((m) => assert.ok(MOVES[m], m));
    assert.equal(ch.npcs.filter((n) => n.kind === "boss").length, 1);
    for (const n of ch.npcs) {
      if (n.foe) assert.ok(FOES[n.foe], n.foe);
      if (n.prophet) assert.ok(HALL_BY_ID[n.prophet], n.prophet);
      if (n.gift?.move) assert.ok(MOVES[n.gift.move], n.gift.move);
      const look = n.look ?? FOES[n.foe]?.look;
      assert.ok(art.looks.includes(look), `${n.id} look ${look}`);
      (n.lines ?? []).forEach((l) => assert.ok(refOk(l), l));
    }
    ch.epilogue.refs.forEach((r) => assert.ok(refOk(r), r));
  });
}

test("every prophet in the hall is met in its chapter", () => {
  assert.equal(HALL.length, 51);
  for (const p of HALL) {
    const ch = CHAPTERS.find((c) => c.id === p.ch);
    assert.ok(ch, `${p.id} chapter ${p.ch}`);
    const met = ch.player === p.id || ch.npcs.some((n) => n.prophet === p.id);
    assert.ok(met, `${p.id} not placed in ${p.ch}`);
    assert.ok(refOk(p.ref), p.ref);
  }
});

test("moves and foes are well formed", () => {
  for (const m of Object.values(MOVES)) {
    assert.ok(MOVE_TYPES.includes(m.type), `${m.id} type ${m.type}`);
    assert.ok(VERSES[m.ref.slice(1)], m.ref);
  }
  for (const f of Object.values(FOES)) {
    assert.ok(HEART_TYPES.includes(f.type), `${f.id} type ${f.type}`);
    assert.ok(art.looks.includes(f.look), `${f.id} look`);
    f.objections.forEach((o) => assert.ok(o.text || VERSES[o.ref.slice(1)], `${f.id} ${o.ref}`));
    assert.ok(refOk(f.win), f.win);
  }
});
