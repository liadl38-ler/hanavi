// Persuasion battle rules. No Phaser here: these run under `node --test`.
//
// The prophet speaks a verse (a "move" with a type). The listener has a heart of a
// given hardness (hp) and a resistance type. Type matchups follow how the prophets
// themselves worked: rebuke wakes the indifferent but crushes the despairing, comfort
// lifts the despairing but lets the greedy off the hook, and so on.

export const MOVE_TYPES = ["תוכחה", "משל", "אות", "נחמה", "מעשה סמלי", "תפילה"];
export const HEART_TYPES = ["עבודה זרה", "גאווה", "פחד", "ייאוש", "חמדנות", "אדישות", "ספקנות"];

// multiplier[moveType][heartType]; missing = 1
export const CHART = {
  "תוכחה":     { "אדישות": 2, "חמדנות": 2, "עבודה זרה": 2, "ייאוש": 0.5, "פחד": 0.5, "גאווה": 0.5 },
  "משל":       { "גאווה": 2, "חמדנות": 2, "ספקנות": 0.5 },
  "אות":       { "ספקנות": 2, "עבודה זרה": 2, "פחד": 2, "אדישות": 0.5 },
  "נחמה":      { "ייאוש": 2, "פחד": 2, "אדישות": 0.5, "חמדנות": 0.5, "גאווה": 0.5 },
  "מעשה סמלי": { "אדישות": 2, "ספקנות": 2, "גאווה": 2, "פחד": 0.5 },
  "תפילה":     {}
};

export const TYPE_HINT = {
  "תוכחה": "מעוררת את האדישים, את החומדים ואת עובדי האלילים. מול מיואשים, מפוחדים וגאים היא רק מקשה את הלב.",
  "משל": "סיפור שגורם לשומע לשפוט את עצמו. חזק מול גאווה וחמדנות, חלש מול ספקנים.",
  "אות": "הוכחה גלויה. חזקה מול ספקנות, עבודה זרה ופחד, חלשה מול אדישות.",
  "נחמה": "פותחת פתח לתקווה. חזקה מול ייאוש ופחד, חלשה מול אדישות, חמדנות וגאווה.",
  "מעשה סמלי": "הנבואה הופכת למשהו שרואים בעיניים. חזק מול אדישות, ספקנות וגאווה.",
  "תפילה": "הנביא עומד לפני ה' ומתחזק. מחזירה כוח רוח ופועלת רק מעט על הלב."
};

export function multiplier(moveType, heartType) {
  return CHART[moveType]?.[heartType] ?? 1;
}

export function maxSpirit(level, bonusHp = 0) {
  return 30 + 5 * level + bonusHp;
}

export function power(level, bonusPow = 0) {
  return 1 + 0.1 * (level - 1) + 0.05 * bonusPow;
}

/** Create battle state. rng is injectable for tests. */
export function createBattle({ player, foe, rng = Math.random }) {
  return {
    rng,
    turn: 0,
    over: null, // "won" | "lost" | "fled"
    player: { level: player.level, hp: player.hp, max: player.max, pow: player.pow ?? 0, uses: {} },
    foe: { ...foe, hpNow: foe.hp, objIndex: 0 },
    log: []
  };
}

/** The prophet speaks. Returns an event describing what happened. */
export function playerAct(b, move) {
  if (b.over) return null;
  const used = b.player.uses[move.id] ?? 0;
  if (move.uses && used >= move.uses) return { kind: "exhausted", move };
  b.player.uses[move.id] = used + 1;
  const ev = { kind: "speak", move, dmg: 0, heal: 0, mult: 1 };
  if (move.type === "תפילה") {
    ev.heal = Math.round(b.player.max * (move.heal ?? 0.4));
    b.player.hp = Math.min(b.player.max, b.player.hp + ev.heal);
    ev.dmg = Math.round(3 * power(b.player.level, b.player.pow));
  } else {
    ev.mult = multiplier(move.type, b.foe.type);
    const variance = 0.9 + b.rng() * 0.2;
    ev.dmg = Math.max(1, Math.round(move.power * power(b.player.level, b.player.pow) * ev.mult * variance));
  }
  b.foe.hpNow = Math.max(0, b.foe.hpNow - ev.dmg);
  if (b.foe.hpNow === 0) b.over = "won";
  b.log.push(ev);
  return ev;
}

/** The listener objects. Objections are used in order, then repeat. */
export function foeAct(b) {
  if (b.over) return null;
  const list = b.foe.objections;
  const obj = list[b.foe.objIndex % list.length];
  b.foe.objIndex++;
  const variance = 0.85 + b.rng() * 0.3;
  // each later objection in the list cuts a little deeper
  const step = 1 + 0.12 * ((b.foe.objIndex - 1) % list.length);
  const dmg = Math.max(1, Math.round(b.foe.atk * step * variance));
  b.player.hp = Math.max(0, b.player.hp - dmg);
  if (b.player.hp === 0) b.over = "lost";
  b.turn++;
  const ev = { kind: "object", obj, dmg };
  b.log.push(ev);
  return ev;
}

export function flee(b) {
  b.over = "fled";
}

export function effectivenessText(mult) {
  if (mult >= 2) return "הדברים נגעו בלב!";
  if (mult <= 0.5) return "הדברים לא נקלטו, והלב התקשה.";
  return "";
}
