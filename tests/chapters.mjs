// Renders every chapter, and plays chapters through to the end by walking up to each NPC.
// Usage: node tests/chapters.mjs <url> <outdir> [chapterIdsToPlay comma-separated]
import { createRequire } from "node:module";
const { chromium } = createRequire(process.cwd() + "/")("playwright");
const [url, out, playList = "sinai"] = process.argv.slice(2);
const IDS = ["sinai", "mitzpa", "yerushalayim", "shomron", "beitel", "yehuda", "churban", "bavel", "bait_sheni"];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const wait = (ms) => page.waitForTimeout(ms);
const state = () => page.evaluate(() => ({
  dialog: !!document.querySelector(".dialog:not(.hidden)"), choice: !!document.querySelector(".dialog .choices .btn"),
  menu: !!document.querySelector(".bt-menu:not(.hidden)"), battle: !!document.querySelector(".battle-ui"),
  overlayBtn: !!document.querySelector(".overlay .btn.gold"), timeline: !!document.querySelector(".timeline")
}));

async function settle(max = 200) {
  for (let i = 0; i < max; i++) {
    const s = await state();
    if (s.timeline) return "timeline";
    if (s.menu) {
      await page.evaluate(() => {
        const { G, MOVES, multiplier } = window.hanaviDebug;
        const foe = document.querySelector(".foe-type").textContent.replace("לב: ", "");
        const spirit = document.querySelector(".ph").textContent.split("/").map(Number);
        const btns = [...document.querySelectorAll(".moves .btn")];
        const moves = G.save.chapters[G.chapter.id].moves.map((id) => MOVES[id]);
        let best = -1, bi = 0;
        moves.forEach((m, i) => {
          if (btns[i].disabled) return;
          const v = m.type === "תפילה" ? (spirit[0] < spirit[1] * 0.35 ? 999 : -1) : m.power * multiplier(m.type, foe);
          if (v > best) { best = v; bi = i; }
        });
        btns[bi].click();
      });
      await wait(250); continue;
    }
    if (s.choice) { await page.click(".dialog .choices .btn.gold"); await wait(250); continue; }
    if (s.dialog) { await page.keyboard.press("Space"); await wait(120); continue; }
    if (s.overlayBtn) {
      const info = await page.evaluate(() => { const o = [...document.querySelectorAll(".overlay")]; const last = o[o.length - 1]; const t = o.map((x) => x.querySelector("h2")?.textContent ?? x.textContent.slice(0, 30)); last.querySelector(".btn.gold")?.click(); return t; });
      if (info.length > 1) console.log("overlays stacked:", info);
      await wait(300); continue;
    }
    if (s.battle) { await wait(200); continue; }
    await wait(150);
    const again = await state();
    if (!again.dialog && !again.menu && !again.battle && !again.overlayBtn && !again.choice) return "free";
  }
  return "stuck";
}

async function goto(id) {
  await page.evaluate((id) => {
    const { G, enterChapter } = window.hanaviDebug;
    enterChapter(id);
    G.save.chapters[id].introSeen = true;
    document.querySelectorAll(".overlay, .title-wrap").forEach((o) => o.remove());
    window.hanaviDebug.uiState.busy = 0;
    window.game.scene.getScene("world").scene.restart({ chapterId: id });
  }, id);
  await wait(700);
}

await page.goto(url);
await page.waitForFunction(() => document.querySelector(".title-wrap"), null, { timeout: 20000 });
await page.evaluate(() => localStorage.clear());
for (const id of IDS) {
  await goto(id);
  await page.screenshot({ path: `${out}/map-${id}.png` });
}
for (const id of playList.split(",")) {
  await goto(id);
  const npcs = await page.evaluate(() => window.game.scene.getScene("world").npcs.map((n) => ({ id: n.id, kind: n.kind, x: n.x, y: n.y })));
  const order = [...npcs.filter((n) => n.kind !== "boss"), npcs.find((n) => n.kind === "boss")];
  for (const n of order) {
    const ok = await page.evaluate(({ x, y }) => {
      const w = window.game.scene.getScene("world");
      for (const [dx, dy, f] of [[0, 1, "up"], [0, -1, "down"], [1, 0, "left"], [-1, 0, "right"]]) {
        if (!w.blocked(x + dx, y + dy)) { w.px = x + dx; w.py = y + dy; w.facing = f; w.player.setPosition(w.px * 16 + 8, w.py * 16 + 15); return true; }
      }
      return false;
    }, n);
    if (!ok) { errors.push(`${id}: no free tile beside ${n.id}`); continue; }
    if (n.kind === "boss") await page.evaluate(() => { const { G } = window.hanaviDebug; G.spirit = 9999; window.game.scene.getScene("world").updateHud(); }); // rests at the well first
    await wait(200);
    await page.keyboard.press("Space");
    await wait(300);
    if (n.kind === "boss") await page.screenshot({ path: `${out}/boss-${id}.png` });
    const r = await settle();
    if (r === "stuck") errors.push(`${id}: stuck at ${n.id}`);
    if (r === "timeline") break;
  }
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem("hanavi-save-v1")));
  const c = save.chapters[id];
  console.log(id, "done:", c.done, "repented:", c.repented.length, "met:", c.met.length, "level:", save.level, "hall:", save.hall.length, "unlocked:", save.unlocked);
  await page.screenshot({ path: `${out}/end-${id}.png` });
}
console.log(JSON.stringify({ errors }, null, 1));
await browser.close();
process.exit(errors.length ? 1 : 0);
