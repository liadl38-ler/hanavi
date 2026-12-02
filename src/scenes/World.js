import Phaser from "phaser";
import art from "../../app/assets/art.json";
import { CHAPTERS } from "../content/chapters.js";
import { HALL, HALL_BY_ID } from "../content/hall.js";
import { MOVES } from "../content/moves.js";
import { FOES } from "../content/foes.js";
import { G, enterChapter, chapterProgress, saveNow, hasSave, resetSave } from "../state.js";
import { gainXp, XP, xpToNext, spiritMax, meetProphet, repent, completeChapter, chapterState } from "../rules/progress.js";
import * as ui from "../ui.js";
import { sfx, music, unlock, setMuted, isMuted } from "../audio.js";
import { isRef, gem } from "../verses.js";
import { frameOf } from "./Boot.js";
import { applyMood } from "../atmosphere.js";

const T = 16;
const SOLID = new Set(art.solid);
const VEC = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };
const FACE = { down: 0, left: 1, right: 2, up: 3 };
const PLAYER_NAME = Object.fromEntries(HALL.map((p) => [p.id, p.name]));
const folkName = (look) => (look.startsWith("woman") ? "אישה מן העם" : look === "child" ? "ילד" : look === "soldier" ? "חייל" : look === "noble" ? "שר" : look === "elder" ? "זקן" : look === "exile" ? "גולה" : "איש מן העם");

export default class World extends Phaser.Scene {
  constructor() { super("world"); }

  init(data) {
    this.attract = !!data.attract;
    this.spawnAtWell = !!data.spawnAtWell;
    this.moving = false;
    this.bumpCooldown = 0;
  }

  create() {
    const ch = this.attract ? CHAPTERS[0] : G.chapter;
    this.ch = ch;
    this.grid = ch.map.map((r) => r.split(""));
    const row = art.themes.indexOf(ch.theme);
    this.tileIndex = (c) => row * art.order.length + Math.max(0, art.order.indexOf(c === "S" ? "." : c));
    const prog = this.attract ? null : chapterProgress();
    if (prog?.gateOpen) this.openGate(false);
    // scatter ground variants so open land does not look tiled
    const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
    const variant = (c, x, y) => {
      const h = hash(x, y) % 100;
      if (c === "." || c === "S") return h < 62 ? "." : h < 76 ? ".1" : h < 90 ? ".2" : ".3";
      if (c === ",") return h < 50 ? "," : ",2";
      return c;
    };
    const data = this.grid.map((r, y) => r.map((c, x) => this.tileIndex(variant(c, x, y))));
    const map = this.make.tilemap({ data, tileWidth: T, tileHeight: T });
    const tileset = map.addTilesetImage("tiles", "tiles", T, T, 0, 0);
    this.layer = map.createLayer(0, tileset, 0, 0);
    this.W = this.grid[0].length; this.H = this.grid.length;
    this.cameras.main.setBounds(0, 0, this.W * T, this.H * T);
    this.cameras.main.setBackgroundColor("#0b0806");
    this.cameras.main.fadeIn(600, 0, 0, 0);

    // tall props, fires and lights
    const lights = [];
    const treeCol = { palm: 0, olive: 1, cypress: 2 }[art.trees[ch.theme]];
    this.grid.forEach((r, y) => r.forEach((c, x) => {
      if (c === "T") this.add.image(x * T + 8, y * T + 16, "props", row * 3 + treeCol).setOrigin(0.5, 1).setDepth(y + 0.6);
      if (c === "A") {
        this.add.sprite(x * T + 8, y * T + 9, "props", 15).setOrigin(0.5, 1).setDepth(y + 0.7).play("flame");
        lights.push({ x: x * T + 8, y: y * T + 2, color: 0xffa040, a: 0.6, r: 1.6 });
      }
      if (c === "W") lights.push({ x: x * T + 8, y: y * T + 8, color: 0x80c8ff, a: 0.18, r: 0.8 });
    }));
    // shimmering water
    const w1 = this.tileIndex("~"), w2 = this.tileIndex("~2");
    this.time.addEvent({ delay: 650, loop: true, callback: () => this.layer.swapByIndex(w1, w2) });

    // NPCs
    this.npcs = ch.npcs.map((n) => {
      const look = n.look ?? FOES[n.foe]?.look;
      const s = this.add.sprite(n.x * T + 8, n.y * T + 15, "chars", frameOf(look, 0, 0)).setOrigin(0.5, 1).setDepth(n.y + 0.5);
      // idle breathing so the people feel alive
      this.tweens.add({ targets: s, scaleY: 1.03, yoyo: true, repeat: -1, duration: Phaser.Math.Between(900, 1400), ease: "Sine.inOut" });
      const mark = this.add.text(n.x * T + 8, n.y * T - 14, "", { fontFamily: "Assistant", fontStyle: "bold", fontSize: "11px", color: "#fff", stroke: "#000", strokeThickness: 3, resolution: 4 }).setOrigin(0.5).setDepth(1050);
      this.tweens.add({ targets: mark, y: mark.y - 2, yoyo: true, repeat: -1, duration: 600, ease: "Sine.inOut" });
      return { ...n, look, sprite: s, mark };
    });
    this.refreshMarks();

    if (this.attract) { applyMood(this, "title", { w: this.W * T, h: this.H * T, lights }); return this.startAttract(); }

    // player
    let sx = 0, sy = 0;
    this.grid.forEach((r, y) => r.forEach((c, x) => { if (ch.map[y][x] === "S") { sx = x; sy = y; } }));
    if (this.spawnAtWell) [sx, sy] = this.besideWell();
    this.px = sx; this.py = sy; this.facing = "down";
    this.player = this.add.sprite(sx * T + 8, sy * T + 15, "chars", frameOf(ch.player, 0, 0)).setOrigin(0.5, 1).setDepth(sy + 0.5);
    applyMood(this, ch.id, { w: this.W * T, h: this.H * T, lights, follow: this.player });
    this.cameras.main.startFollow(this.player, true, 0.2, 0.2);
    this.cameras.main.setRoundPixels(true);

    this.keys = this.input.keyboard.addKeys("UP,DOWN,LEFT,RIGHT,W,A,S,D");
    // scene emitters outlive a restart: remove our listeners on shutdown or they stack up
    const onKey = (e) => this.onKey(e), onWake = (_s, data) => this.afterBattle(data);
    this.input.keyboard.on("keydown", onKey);
    this.events.on("wake", onWake);
    this.events.once("shutdown", () => { this.input.keyboard.off("keydown", onKey); this.events.off("wake", onWake); });
    this.prompt = this.add.text(0, 0, "", { fontFamily: "Assistant", fontStyle: "bold", fontSize: "9px", color: "#f1e6cf", backgroundColor: "#1d1712cc", padding: { x: 3, y: 1 }, resolution: 4, rtl: true }).setOrigin(0.5, 1).setDepth(1100).setVisible(false);

    music(ch.id);
    this.updateHud();
    const st = chapterState(G.save, ch.id);
    if (!st.introSeen) {
      st.introSeen = true; saveNow();
      const idx = CHAPTERS.indexOf(ch);
      ui.narration({ eyebrow: `פרק ${gem(idx + 1)} · ${ch.place} · ${ch.era}`, heading: ch.title, lines: ch.intro, button: "צא לדרך" });
    }
  }

  // ── title screen backdrop ──
  startAttract() {
    const cam = this.cameras.main;
    cam.setZoom(1);
    cam.scrollX = 0; cam.scrollY = 40;
    this.tweens.add({ targets: cam, scrollX: this.W * T - 480, duration: 30000, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.npcs.forEach((n) => n.mark.setVisible(false));
    this.npcs.forEach((n, i) => this.time.addEvent({ delay: 900 + i * 300, loop: true, callback: () => n.sprite.setFrame(frameOf(n.look, Phaser.Math.Between(0, 3), 0)) }));
    ui.hud(null);
    if (G.pendingTimeline) { G.pendingTimeline = false; music("title"); this.openTimeline(); }
    else this.showTitle();
  }

  showTitle() {
    const electron = !!window.hanaviDesktop;
    const t = ui.title({
      canContinue: hasSave() && G.save.hall.length > 0,
      onContinue: () => { unlock(); t.close(); this.openTimeline(); },
      onNew: async () => {
        unlock();
        if (hasSave() && G.save.hall.length > 0) {
          t.close();
          const ok = await ui.confirmBox("מסע חדש ימחק את ההתקדמות השמורה. להתחיל מחדש?", "כן, מסע חדש", "לא");
          if (!ok) return this.showTitle();
        } else t.close();
        resetSave();
        this.openTimeline();
      },
      onHall: () => { unlock(); t.close(); ui.hall({ entries: HALL, met: G.save.hall, chapters: CHAPTERS, onClose: () => this.showTitle() }); },
      onHelp: async () => { unlock(); t.close(); await ui.help(); this.showTitle(); },
      onQuit: electron ? () => window.close() : null
    });
    music("title");
  }

  openTimeline(onBack) {
    ui.timeline({
      chapters: CHAPTERS, save: G.save,
      onPick: (id) => {
        enterChapter(id); ui.hud(null);
        this.cameras.main.fadeOut(450, 0, 0, 0);
        this.cameras.main.once("camerafadeoutcomplete", () => this.scene.restart({ chapterId: id }));
      },
      onBack: onBack ?? (() => this.showTitle())
    });
  }

  // ── map helpers ──
  charAt(x, y) { return this.grid[y]?.[x] ?? "#"; }
  npcAt(x, y) { return this.npcs.find((n) => n.x === x && n.y === y); }
  blocked(x, y) {
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return true;
    const c = this.charAt(x, y);
    return SOLID.has(c) || c === "G" || !!this.npcAt(x, y);
  }
  besideWell() {
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      if (this.charAt(x, y) !== "W") continue;
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) if (!this.blocked(x + dx, y + dy)) return [x + dx, y + dy];
    }
    return [this.px, this.py];
  }
  openGate(animate = true) {
    this.grid.forEach((r, y) => r.forEach((c, x) => {
      if (c !== "G") return;
      r[x] = ":";
      if (this.layer) this.layer.putTileAt(this.tileIndex(":"), x, y);
    }));
    if (animate) {
      sfx.gate();
      this.cameras.main.flash(500, 230, 184, 92);
      this.cameras.main.shake(300, 0.004);
    }
  }

  refreshMarks() {
    const st = this.attract ? { repented: [], met: [] } : chapterState(G.save, this.ch.id);
    for (const n of this.npcs) {
      let t = "", color = "#fff";
      if (n.kind === "prophet" && !st.met.includes(n.id)) { t = "✦"; color = "#f2cb76"; }
      if ((n.kind === "sinner" || n.kind === "boss") && !st.repented.includes(n.id)) { t = n.kind === "boss" ? "!!" : "!"; color = "#ff8a5c"; }
      if ((n.kind === "sinner" || n.kind === "boss") && st.repented.includes(n.id)) { t = "♥"; color = "#7fc8f0"; }
      n.mark.setText(t).setColor(color);
    }
  }

  updateHud() {
    const p = chapterProgress();
    const max = spiritMax(G.save);
    G.spirit = Math.min(G.spirit, max);
    ui.hud({
      title: `${PLAYER_NAME[this.ch.player]} · ${this.ch.title}`,
      goal: p.gateOpen ? (p.bossDone ? "הפרק הושלם" : "השער פתוח. לך אל הדמות שמאחוריו") : this.ch.goal,
      done: p.done + (p.bossDone ? 1 : 0), total: p.sinners + 1,
      spirit: G.spirit, max, level: G.save.level, xp: G.save.xp, xpNext: xpToNext(G.save.level)
    });
  }

  // ── input ──
  onKey(e) {
    if (this.attract || ui.state.busy || this.moving || this.locked) return;
    if (e.key === " " || e.key === "Enter" || e.key === "z" || e.key === "Z") { e.preventDefault(); this.interact(); }
    else if (e.key === "Escape") this.pause();
    else if (e.key === "m" || e.key === "M" || e.key === "צ") { setMuted(!isMuted()); ui.toast(isMuted() ? "הצלילים כבויים" : "הצלילים פועלים"); }
  }

  update(_t, dt) {
    if (this.attract || !this.player) return;
    this.bumpCooldown -= dt;
    this.updatePrompt();
    if (this.moving || ui.state.busy || this.locked) return;
    const k = this.keys;
    const dir = (k.LEFT.isDown || k.A.isDown) ? "left" : (k.RIGHT.isDown || k.D.isDown) ? "right" : (k.UP.isDown || k.W.isDown) ? "up" : (k.DOWN.isDown || k.S.isDown) ? "down" : null;
    if (!dir) {
      if (this.player.anims.isPlaying) { this.player.anims.stop(); this.player.setFrame(frameOf(this.ch.player, FACE[this.facing], 0)); }
      return;
    }
    this.facing = dir;
    const [dx, dy] = VEC[dir], nx = this.px + dx, ny = this.py + dy;
    if (this.blocked(nx, ny)) {
      this.player.anims.stop(); this.player.setFrame(frameOf(this.ch.player, FACE[dir], 0));
      if (this.bumpCooldown <= 0) { sfx.bump(); this.bumpCooldown = 350; }
      return;
    }
    this.moving = true; this.px = nx; this.py = ny;
    this.player.anims.play(`${this.ch.player}-walk-${dir}`, true);
    this.tweens.add({
      targets: this.player, x: nx * T + 8, y: ny * T + 15, duration: 150,
      onComplete: () => { this.moving = false; this.player.setDepth(ny + 0.5); }
    });
  }

  front() { const [dx, dy] = VEC[this.facing]; return [this.px + dx, this.py + dy]; }

  updatePrompt() {
    const [fx, fy] = this.front();
    const n = this.npcAt(fx, fy), c = this.charAt(fx, fy);
    let t = "";
    if (n) t = n.kind === "folk" ? "רווח: לדבר" : n.kind === "prophet" ? `רווח: ${HALL_BY_ID[n.prophet].name}` : `רווח: ${FOES[n.foe].name}`;
    else if (c === "W") t = "רווח: לנוח ליד הבאר";
    else if (c === "G") t = "השער סגור";
    this.prompt.setVisible(!!t && !ui.state.busy && !this.moving).setText(t).setPosition(this.player.x, this.player.y - 26);
  }

  async interact() {
    const [fx, fy] = this.front();
    const npc = this.npcAt(fx, fy);
    if (npc) return this.talk(npc);
    const c = this.charAt(fx, fy);
    if (c === "W") return this.rest();
    if (c === "G") {
      const p = chapterProgress();
      return ui.say({ text: `השער סגור. קודם השב את לב העם (${p.done}/${p.sinners}). אנשים שמחכים לשיחה מסומנים ב-!` });
    }
    if (c === "C") return ui.say({ text: "פסל אליל. העם מביא לו מנחות. אבן ומתכת שאין בהן רוח." });
    if (c === "A") return ui.say({ text: "מזבח אבנים. האש עליו דולקת." });
  }

  faceToward(n) {
    const dx = this.px - n.x, dy = this.py - n.y;
    const f = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 1) : (dy > 0 ? 0 : 3);
    n.sprite.setFrame(frameOf(n.look, f, 0));
  }

  async rest() {
    G.spirit = spiritMax(G.save);
    sfx.heal();
    saveNow();
    this.updateHud();
    await ui.say({ text: "שתית מן הבאר ונחת מעט. רוח הנביא התחדשה, והמסע נשמר." });
  }

  async talk(n) {
    this.faceToward(n);
    const st = chapterState(G.save, this.ch.id);
    if (n.kind === "folk") {
      await ui.sayAll(n.lines, { speaker: n.name ?? folkName(n.look), look: n.look });
    } else if (n.kind === "prophet") {
      const p = HALL_BY_ID[n.prophet];
      if (!st.met.includes(n.id)) {
        await ui.say({ speaker: p.name, sub: p.title, text: p.bio, look: n.look });
        if (p.say) await ui.say({ speaker: p.name, sub: p.title, text: p.say, look: n.look });
        await ui.say({ speaker: p.name, sub: p.title, ref: p.ref, look: n.look });
        meetProphet(G.save, this.ch.id, n.id);
        ui.toast(`נכנס להיכל הנביאים: <b>${p.name}</b>`);
        this.giveGift(n.gift);
        this.gainXp(XP.prophet);
        saveNow(); this.refreshMarks(); this.updateHud();
      } else {
        await ui.say({ speaker: p.name, sub: p.title, text: "לך בשלום, ותזכור את הדברים.", ref: p.ref, look: n.look });
      }
    } else {
      const foe = FOES[n.foe];
      if (st.repented.includes(n.id)) {
        await ui.say({ speaker: foe.name, look: n.look, ...(isRef(foe.win) ? { ref: foe.win } : { text: foe.win }) });
      } else {
        await ui.say({ speaker: foe.name, text: foe.intro, look: n.look });
        const weak = n.kind === "boss" && G.spirit < spiritMax(G.save) * 0.6;
        const c = await ui.choose({ speaker: PLAYER_NAME[this.ch.player], look: this.ch.player, text: weak ? `רוחך חלשה (${G.spirit}/${spiritMax(G.save)}). כדאי לנוח קודם ליד הבאר. לדבר בכל זאת?` : "לדבר איתו על לבו?", options: ["לדבר", "לא עכשיו"] });
        ui.closeDialog();
        if (c === 0) this.startBattle(n);
      }
    }
    ui.closeDialog();
  }

  giveGift(gift) {
    if (!gift) return;
    const st = chapterState(G.save, this.ch.id);
    if (gift.move && !st.moves.includes(gift.move)) {
      st.moves.push(gift.move); sfx.good();
      ui.toast(`פסוק חדש: <b>${MOVES[gift.move].name}</b> (${MOVES[gift.move].type})`);
    }
    if (gift.hp) { G.save.bonusHp += gift.hp; G.spirit += gift.hp; sfx.good(); ui.toast(`ברכה: <b>+${gift.hp}</b> לרוח הנביא`); }
    if (gift.pow) { G.save.bonusPow += gift.pow; sfx.good(); ui.toast("ברכה: <b>הדברים שלך חזקים יותר</b>"); }
  }

  gainXp(n) {
    const up = gainXp(G.save, n);
    if (up) {
      sfx.level();
      G.spirit = spiritMax(G.save);
      ui.toast(`עלית לדרגה <b>${G.save.level}</b>. רוח הנביא התחדשה.`);
    }
  }

  startBattle(n) {
    this.locked = true;
    this.prompt.setVisible(false);
    ui.hudVisible(false);
    this.cameras.main.flash(250, 255, 240, 200);
    this.time.delayedCall(260, () => {
      this.scene.launch("battle", { npcId: n.id, foeId: n.foe });
      this.scene.sleep();
    });
  }

  async afterBattle({ result, npcId }) {
    this.locked = false;
    ui.hudVisible(true);
    music(this.ch.id);
    const n = this.npcs.find((x) => x.id === npcId);
    const before = chapterProgress();
    if (result === "won") {
      repent(G.save, this.ch.id, npcId);
      this.gainXp(n.kind === "boss" ? XP.boss : XP.sinner);
      if (n.prophet) {
        meetProphet(G.save, this.ch.id, n.prophet);
        ui.toast(`נכנס להיכל הנביאים: <b>${HALL_BY_ID[n.prophet].name}</b>`);
      }
      this.giveGift(n.gift);
      saveNow(); this.refreshMarks();
      const after = chapterProgress();
      this.updateHud();
      this.tweens.add({ targets: n.sprite, scale: 1.3, yoyo: true, duration: 200 });
      if (!before.gateOpen && after.gateOpen) {
        this.openGate(true);
        await ui.say({ text: "כל אנשי המקום שבו אל ה'. השער נפתח." });
        ui.closeDialog();
        this.updateHud();
      }
      if (n.kind === "boss") await this.finishChapter();
    } else if (result === "lost") {
      sfx.lose();
      await ui.say({ text: "הטענות הכבידו עליך, ורוחך נחלשה. גם אליהו ישב תחת הרותם וביקש לנוח. חזור אל הבאר ונסה שוב." });
      ui.closeDialog();
      const [x, y] = this.besideWell();
      this.px = x; this.py = y; this.player.setPosition(x * T + 8, y * T + 15).setDepth(y + 0.5);
      G.spirit = spiritMax(G.save);
      this.updateHud();
    } else {
      this.updateHud();
    }
  }

  async finishChapter() {
    const idx = CHAPTERS.indexOf(this.ch);
    completeChapter(G.save, idx, this.ch.id);
    saveNow();
    music("epilogue");
    await ui.narration({ eyebrow: `סוף פרק ${gem(idx + 1)} · מה קרה באמת`, heading: this.ch.title, lines: [this.ch.epilogue.text], refs: this.ch.epilogue.refs, button: idx === CHAPTERS.length - 1 ? "לסוף המסע" : "לציר הזמן" });
    if (idx === CHAPTERS.length - 1) {
      await ui.narration({
        eyebrow: "סוף המסע", heading: "חותם הנביאים",
        lines: [
          `עברת תשעה דורות, ממשה ועד חגי, ופגשת ${G.save.hall.length} מתוך 51 הנביאים והנביאות שמנו חז"ל.`,
          "רוב הנביאים לא ראו את העם שב בימיהם. ובכל זאת הדברים שלהם נשמרו, נכתבו מחדש אחרי שנשרפו, ונקראים עד היום.",
          "מלאכי, האחרון בנביאים, סיים את הנבואה בהבטחה:"
        ],
        refs: ["@Malachi|3|23", "@Malachi|3|24"], button: "חזרה למסך הפתיחה"
      });
      ui.hud(null);
      this.scene.restart({ attract: true });
      return;
    }
    ui.hud(null);
    G.pendingTimeline = true; // open the timeline instead of the title screen
    this.scene.restart({ attract: true });
  }

  pause() {
    this.prompt.setVisible(false);
    const resume = () => {};
    ui.pauseMenu({
      muted: isMuted(),
      onResume: resume,
      onMoves: async () => { await ui.movesSheet(chapterState(G.save, this.ch.id).moves.map((id) => MOVES[id])); },
      onChart: async () => { await ui.typeChart(); },
      onHall: () => ui.hall({ entries: HALL, met: G.save.hall, chapters: CHAPTERS, onClose: resume }),
      onMute: () => { setMuted(!isMuted()); ui.toast(isMuted() ? "הצלילים כבויים" : "הצלילים פועלים"); },
      onTimeline: () => { saveNow(); this.openTimeline(resume); }
    });
  }
}
