import Phaser from "phaser";
import Boot from "./scenes/Boot.js";
import World from "./scenes/World.js";
import Battle from "./scenes/Battle.js";

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: 480,
  height: 270,
  pixelArt: true,
  backgroundColor: "#0b0806",
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.NO_CENTER },
  input: { keyboard: { capture: [32, 37, 38, 39, 40] } },
  scene: [Boot, World, Battle]
});
Object.assign(window, { game });

// test hook used by the headless play-through (tests/chapters.mjs)
import { G, enterChapter } from "./state.js";
import { MOVES } from "./content/moves.js";
import { multiplier } from "./rules/battle.js";
import { state as uiState } from "./ui.js";
window.hanaviDebug = { G, enterChapter, MOVES, multiplier, uiState };
