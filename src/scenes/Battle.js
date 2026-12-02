import Phaser from "phaser";
import { FOES } from "../content/foes.js";
import { MOVES } from "../content/moves.js";
import { HALL_BY_ID } from "../content/hall.js";
import { G, saveNow } from "../state.js";
import { chapterState, spiritMax } from "../rules/progress.js";
import { createBattle, playerAct, foeAct, flee, effectivenessText } from "../rules/battle.js";
import * as ui from "../ui.js";
import { sfx, music, jingle } from "../audio.js";
import { isRef } from "../verses.js";
import { frameOf } from "./Boot.js";
import { battleBackdrop } from "../atmosphere.js";


export default class Battle extends Phaser.Scene {
  constructor() { super("battle"); }

  init({ npcId, foeId }) {
    this.npcId = npcId;
    this.foe = FOES[foeId];
  }

  create() {
    const ch = G.chapter;
    battleBackdrop(this, ch.theme, ch.id);
    if (!this.textures.exists("spark")) {
      const s = this.make.graphics({ x: 0, y: 0 }, false);
      s.fillStyle(0xffffff, 1).fillRect(0, 0, 3, 3);
      s.generateTexture("spark", 3, 3);
      s.destroy();
    }
    this.foeSprite = this.add.sprite(130, 194, "chars", frameOf(this.foe.look, 2, 0)).setOrigin(0.5, 1).setScale(4).setDepth(10);
    this.playerSprite = this.add.sprite(350, 194, "chars", frameOf(ch.player, 1, 0)).setOrigin(0.5, 1).setScale(4).setDepth(10);
    this.heart = this.add.graphics().setDepth(20);
    this.heartPos = { x: 130, y: 76 };
    this.drawHeart(1);
    this.tweens.add({ targets: this.foeSprite, scaleY: 4.12, yoyo: true, repeat: -1, duration: 900, ease: "Sine.inOut" });
    this.tweens.add({ targets: this.playerSprite, scaleY: 4.12, yoyo: true, repeat: -1, duration: 1000, ease: "Sine.inOut", delay: 300 });
    this.cameras.main.fadeIn(350, 0, 0, 0);
    music(this.foe.boss ? "boss" : "battle");
    this.run();
  }

  /** The listener's heart: grey stone when hard, warm red as it softens (Yechezkel 36:26). */
  drawHeart(ratio) {
    const g = this.heart, { x, y } = this.heartPos;
    const stone = Phaser.Display.Color.ValueToColor(0x6b6b6b), flesh = Phaser.Display.Color.ValueToColor(0xe0604a);
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(flesh, stone, 100, Math.round(ratio * 100));
    const col = Phaser.Display.Color.GetColor(c.r, c.g, c.b);
    g.clear();
    g.fillStyle(0x000000, 0.6);
    g.fillCircle(x - 6, y - 3, 8).fillCircle(x + 6, y - 3, 8).fillTriangle(x - 13, y, x + 13, y, x, y + 15);
    g.fillStyle(col, 1);
    g.fillCircle(x - 6, y - 3, 6.5).fillCircle(x + 6, y - 3, 6.5).fillTriangle(x - 12, y - 1, x + 12, y - 1, x, y + 13);
    g.fillStyle(0xffffff, 0.35).fillCircle(x - 7, y - 5, 2);
    if (ratio > 0.5) { g.lineStyle(1, 0x2a2a2a, 0.8).lineBetween(x - 3, y - 6, x + 2, y + 2).lineBetween(x + 2, y + 2, x - 1, y + 8); }
  }

  floatText(x, y, text, color) {
    const t = this.add.text(x, y, text, { fontFamily: "Assistant", fontStyle: "bold", fontSize: "14px", color, stroke: "#000", strokeThickness: 4, resolution: 4 }).setOrigin(0.5);
    this.tweens.add({ targets: t, y: y - 24, alpha: 0, duration: 1100, ease: "Cubic.out", onComplete: () => t.destroy() });
  }

  burst(x, y, tint) {
    const p = this.add.particles(x, y, "spark", { speed: { min: 30, max: 110 }, lifespan: 700, quantity: 18, scale: { start: 1.2, end: 0 }, tint, emitting: false });
    p.explode(18);
    this.time.delayedCall(900, () => p.destroy());
  }

  wait(ms) { return new Promise((r) => this.time.delayedCall(ms, r)); }

  async run() {
    const ch = G.chapter, st = chapterState(G.save, ch.id);
    const max = spiritMax(G.save);
    const playerName = HALL_BY_ID[ch.player].name;
    const b = createBattle({ player: { level: G.save.level, hp: Math.max(1, Math.min(G.spirit, max)), max, pow: G.save.bonusPow }, foe: this.foe });
    G.save.learned ??= {};
    ui.battleOpen({ foe: this.foe, player: { name: playerName } });
    ui.battleUpdate(b);
    await ui.say({ speaker: this.foe.name, sub: `לב: ${this.foe.type}`, text: this.foe.intro, look: this.foe.look });

    while (!b.over) {
      ui.battleUpdate(b);
      const pick = await ui.battleMenu({ moves: st.moves.map((id) => MOVES[id]), b, learned: G.save.learned });
      if (pick === "chart") { await ui.typeChart(); continue; }
      if (pick === "flee") { flee(b); break; }
      const move = MOVES[pick];
      const ev = playerAct(b, move);
      if (ev.kind === "exhausted") continue;
      sfx.speak();
      this.tweens.add({ targets: this.playerSprite, x: 338, yoyo: true, duration: 140 });
      await ui.say({ speaker: playerName, sub: `${move.name} · ${move.type}`, ref: move.ref, look: ch.player });
      if (move.type === "תפילה") {
        sfx.heal();
        this.burst(350, 150, 0x9fd0ff);
        this.floatText(350, 92, `+${ev.heal}`, "#9fe07a");
      } else {
        G.save.learned[`${move.type}|${this.foe.type}`] = ev.mult;
        if (ev.mult > 1) sfx.good(); else if (ev.mult < 1) sfx.weak();
        this.foeSprite.setTintFill ? this.foeSprite.setTint(0xffffff) : null;
        this.tweens.add({ targets: this.foeSprite, x: 122, yoyo: true, repeat: 2, duration: 60, onComplete: () => this.foeSprite.clearTint() });
        this.burst(130, 150, ev.mult > 1 ? 0xffd27a : 0xffffff);
      }
      this.floatText(130, 56, `-${ev.dmg}`, ev.mult > 1 ? "#ffd27a" : ev.mult < 1 ? "#aaaaaa" : "#ffffff");
      this.drawHeart(b.foe.hpNow / b.foe.hp);
      ui.battleUpdate(b);
      const eff = move.type === "תפילה" ? "" : effectivenessText(ev.mult);
      if (eff) await ui.say({ text: eff });
      if (b.over) break;
      await this.wait(250);
      const fe = foeAct(b);
      this.tweens.add({ targets: this.foeSprite, x: 142, yoyo: true, duration: 140 });
      await ui.say({ speaker: this.foe.name, look: this.foe.look, ...(fe.obj.ref ? { ref: fe.obj.ref } : { text: fe.obj.text }) });
      sfx.hurt();
      this.cameras.main.shake(180, 0.006);
      this.playerSprite.setTint(0xff8080);
      this.time.delayedCall(200, () => this.playerSprite.clearTint());
      this.floatText(350, 92, `-${fe.dmg}`, "#ff8a6a");
      ui.battleUpdate(b);
    }

    if (b.over === "won") {
      jingle("victory");
      this.drawHeart(0);
      this.burst(130, 76, 0xffd27a);
      this.foeSprite.setFrame(frameOf(this.foe.look, 0, 0));
      await ui.say({ speaker: this.foe.name, look: this.foe.look, ...(isRef(this.foe.win) ? { ref: this.foe.win } : { text: this.foe.win }) });
    }
    G.spirit = b.over === "lost" ? 0 : b.player.hp;
    saveNow();
    ui.battleClose();
    const world = this.scene.get("world");
    this.scene.stop();
    this.scene.wake("world", { result: b.over, npcId: this.npcId });
    void world;
  }
}
