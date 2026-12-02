import Phaser from "phaser";
import art from "../../app/assets/art.json";
import { loadPortraits } from "../ui.js";

export default class Boot extends Phaser.Scene {
  constructor() { super("boot"); }

  preload() {
    this.load.spritesheet("tiles", "assets/tiles.png", { frameWidth: 16, frameHeight: 16 });
    this.load.spritesheet("chars", "assets/chars.png", { frameWidth: 16, frameHeight: 24 });
    this.load.spritesheet("props", "assets/props.png", { frameWidth: 16, frameHeight: 32 });
  }

  async create() {
    // walk animations: row per look, columns = facing*3 + frame (down, left, right, up)
    const dirs = ["down", "left", "right", "up"];
    art.looks.forEach((look, row) => {
      dirs.forEach((d, f) => {
        const base = row * 12 + f * 3;
        this.anims.create({ key: `${look}-walk-${d}`, frames: [base + 1, base, base + 2, base].map((frame) => ({ key: "chars", frame })), frameRate: 8, repeat: -1 });
      });
    });
    this.anims.create({ key: "flame", frames: [15, 16, 17, 16].map((frame) => ({ key: "props", frame })), frameRate: 9, repeat: -1 });
    await Promise.all([loadPortraits(), document.fonts?.ready ?? Promise.resolve()]);
    try { await Promise.all([document.fonts.load('700 20px "Frank Ruhl Libre"', "א"), document.fonts.load('700 20px "Assistant"', "א")]); } catch { /* fonts optional */ }
    this.scene.start("world", { attract: true });
  }
}

export const frameOf = (look, facing = 0, step = 0) => art.looks.indexOf(look) * 12 + facing * 3 + step;
export const DIRS = { down: 0, left: 1, right: 2, up: 3 };
