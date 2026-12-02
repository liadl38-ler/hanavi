// Headless play-through of chapter 1: title → timeline → walk → meet a prophet → persuade → screenshots.
// Usage: node tests/smoke.mjs <url> <outdir>
import { createRequire } from "node:module";
const { chromium } = createRequire(process.cwd() + "/")("playwright");

const url = process.argv[2] ?? "http://localhost:8123/index.html";
const out = process.argv[3] ?? ".";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const key = async (k, n = 1, gap = 120) => { for (let i = 0; i < n; i++) { await page.keyboard.press(k); await page.waitForTimeout(gap); } };
const hold = async (k, ms) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); await page.waitForTimeout(250); };
const dialogOpen = () => page.evaluate(() => !!document.querySelector(".dialog:not(.hidden)"));
const through = async (max = 12) => { for (let i = 0; i < max && (await dialogOpen()); i++) await key("Space", 1, 450); };
const world = () => page.evaluate(() => { const w = window.game.scene.getScene("world"); return { x: w.px, y: w.py, f: w.facing, busy: document.querySelector(".dialog:not(.hidden), .overlay") !== null }; });

await page.goto(url);
await page.waitForFunction(() => document.querySelector(".title-wrap"), null, { timeout: 20000 });
await page.waitForTimeout(800);
await shot("01-title");
await page.click('[data-a="new"]');
await page.waitForSelector(".timeline");
await shot("02-timeline");
await page.click(".node");
await page.waitForSelector(".overlay .sheet");
await page.waitForTimeout(500);
await shot("03-intro");
await page.click(".overlay .btn.gold");
await page.waitForTimeout(400);
await shot("04-world");

// walk from the mountain down to Joshua (18,3): start is (18,2) facing down → he is right below
console.log("start", await world());
await key("Space", 1, 600);
await shot("05-prophet");
await key("Space", 4, 500);
await shot("06-verse");
await through();
await page.waitForTimeout(300);
await shot("06b-gift");
console.log("after joshua", await world(), await page.evaluate(() => JSON.parse(localStorage.getItem("hanavi-save-v1")).hall));

// go around Joshua and down the path to the calf dancer at (8,9): walk left then down
await hold("ArrowLeft", 330);
await hold("ArrowDown", 900);
console.log("pos", await world());
await hold("ArrowLeft", 1100);
console.log("pos", await world());
await hold("ArrowDown", 1000);
console.log("pos", await world());
await shot("07-walk");

// warp next to the dancer for the battle test
await page.evaluate(() => { const w = window.game.scene.getScene("world"); w.px = 8; w.py = 10; w.player.setPosition(8 * 16 + 8, 10 * 16 + 15); w.facing = "up"; });
await page.waitForTimeout(300);
await key("Space", 1, 600);
await key("Space", 2, 500);
await shot("08-ask");
await page.click(".choices .btn.gold"); // "לדבר"
await page.waitForTimeout(1200);
await shot("09-battle-intro");
await key("Space", 1, 800);
await shot("10-battle-menu");
let rounds = 0;
while (rounds++ < 14) {
  const st = await page.evaluate(() => ({ menu: !!document.querySelector(".bt-menu:not(.hidden)"), battle: !!document.querySelector(".battle-ui") }));
  if (!st.battle) break;
  if (st.menu) {
    await page.click(".moves .btn:not([disabled])"); // first verse: "מי לה' אליי" (rebuke, strong vs idolatry)
    await page.waitForTimeout(700);
    if (rounds === 1) await shot("11-verse");
  }
  await key("Space", 1, 500);
}
await page.waitForTimeout(800);
await shot("12-after");
console.log("repented", await page.evaluate(() => JSON.parse(localStorage.getItem("hanavi-save-v1")).chapters.sinai));
await key("Escape", 1, 500);
await shot("13-pause");
await page.click('[data-a="hall"]');
await page.waitForTimeout(400);
await page.click(".pcard:not(.locked)");
await page.waitForTimeout(300);
await shot("14-hall");
console.log("music loaded:", await page.evaluate(() => performance.getEntriesByType("resource").filter((r) => r.name.endsWith(".ogg")).map((r) => r.name.split("/").pop())));
// oggs
console.log(JSON.stringify({ errors }, null, 1));
await browser.close();
process.exit(errors.length ? 1 : 0);
