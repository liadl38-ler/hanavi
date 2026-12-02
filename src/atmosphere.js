// Per-chapter atmosphere: colour grading, vignette, light around fires, drifting particles,
// cloud shadows and light rays. Everything here is visual only.
import Phaser from "phaser";

export const MOODS = {
  //            grade colour, strength   particles   clouds  rays   night (player lantern)
  title:        { grade: 0xffd8a8, a: 0.22, fx: "dust", clouds: true, rays: true },
  sinai:        { grade: 0xffd2a0, a: 0.20, fx: "dust", clouds: true, rays: false },
  mitzpa:       { grade: 0xffe2a8, a: 0.18, fx: "pollen", clouds: true, rays: true },
  yerushalayim: { grade: 0xfff0d0, a: 0.10, fx: "pollen", clouds: true, rays: true, birds: true },
  shomron:      { grade: 0xffcf80, a: 0.30, fx: "dust", clouds: false, rays: false, haze: 0xe8c070 },
  beitel:       { grade: 0xd8a0b8, a: 0.36, fx: "fireflies", clouds: false, rays: false, dusk: true },
  yehuda:       { grade: 0xe0a080, a: 0.38, fx: "smoke", clouds: false, rays: false, dusk: true },
  churban:      { grade: 0xc07060, a: 0.48, fx: "embers", clouds: false, rays: false, dusk: true },
  bavel:        { grade: 0x7088c8, a: 0.55, fx: "fireflies", clouds: false, rays: false, night: true, mist: true },
  bait_sheni:   { grade: 0xffe0b0, a: 0.16, fx: "pollen", clouds: true, rays: true, birds: true }
};

function makeTextures(scene) {
  const tx = scene.textures;
  const radial = (key, size, stops) => {
    if (tx.exists(key)) return;
    const t = tx.createCanvas(key, size, size);
    const g = t.getContext();
    const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([o, c]) => grd.addColorStop(o, c));
    g.fillStyle = grd; g.fillRect(0, 0, size, size);
    t.refresh();
  };
  radial("glow", 64, [[0, "rgba(255,255,255,1)"], [0.35, "rgba(255,255,255,0.45)"], [1, "rgba(255,255,255,0)"]]);
  radial("mote", 8, [[0, "rgba(255,255,255,1)"], [1, "rgba(255,255,255,0)"]]);
  radial("cloud", 128, [[0, "rgba(0,0,0,1)"], [0.6, "rgba(0,0,0,0.6)"], [1, "rgba(0,0,0,0)"]]);
  radial("puff", 32, [[0, "rgba(200,190,180,0.9)"], [1, "rgba(200,190,180,0)"]]);
  if (!tx.exists("vignette")) {
    const t = tx.createCanvas("vignette", 480, 270);
    const g = t.getContext();
    const grd = g.createRadialGradient(240, 135, 90, 240, 135, 300);
    grd.addColorStop(0, "rgba(0,0,0,0)"); grd.addColorStop(1, "rgba(10,5,0,0.75)");
    g.fillStyle = grd; g.fillRect(0, 0, 480, 270);
    t.refresh();
  }
  if (!tx.exists("ray")) {
    const t = tx.createCanvas("ray", 32, 256);
    const g = t.getContext();
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, "rgba(255,240,200,0.55)"); grd.addColorStop(1, "rgba(255,240,200,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 32, 256);
    const side = g.createLinearGradient(0, 0, 32, 0);
    t.refresh();
    void side;
  }
  if (!tx.exists("bird")) {
    const t = tx.createCanvas("bird", 5, 3);
    const g = t.getContext();
    g.fillStyle = "#2a2018";
    [[0, 0], [1, 1], [2, 2], [3, 1], [4, 0]].forEach(([x, y]) => g.fillRect(x, y, 1, 1));
    t.refresh();
  }
}

/** Builds the mood layer for a map of w x h pixels. Returns helpers the scene can use. */
export function applyMood(scene, key, { w, h, lights = [], follow = null } = {}) {
  makeTextures(scene);
  const m = MOODS[key] ?? MOODS.title;
  const ADD = Phaser.BlendModes.ADD, MUL = Phaser.BlendModes.MULTIPLY;
  const top = 900;

  // cloud shadows drifting over the land
  if (m.clouds) {
    for (let i = 0; i < 4; i++) {
      const c = scene.add.image(Phaser.Math.Between(0, w), Phaser.Math.Between(0, h), "cloud").setScale(2.2, 1.3).setAlpha(0.1).setDepth(top - 5);
      scene.tweens.add({ targets: c, x: c.x + w + 300, duration: Phaser.Math.Between(60000, 90000), repeat: -1, onRepeat: () => { c.x = -300; c.y = Phaser.Math.Between(0, h); } });
    }
  }

  // colour grade over everything in the world
  scene.add.rectangle(0, 0, 480, 270, m.grade, 1).setOrigin(0).setScrollFactor(0).setDepth(top).setBlendMode(MUL).setAlpha(m.a);
  if (m.haze) scene.add.rectangle(0, 0, 480, 270, m.haze, 0.08).setOrigin(0).setScrollFactor(0).setDepth(top + 1).setBlendMode(ADD);

  // warm light around fires, wells, and the prophet at night
  for (const L of lights) {
    const g = scene.add.image(L.x, L.y, "glow").setBlendMode(ADD).setTint(L.color ?? 0xffb050).setAlpha(L.a ?? 0.55).setScale(L.r ?? 1.4).setDepth(top + 2);
    scene.tweens.add({ targets: g, alpha: (L.a ?? 0.55) * 0.7, scale: (L.r ?? 1.4) * 0.92, yoyo: true, repeat: -1, duration: Phaser.Math.Between(180, 320) });
  }
  if ((m.night || m.dusk) && follow) {
    const lamp = scene.add.image(follow.x, follow.y, "glow").setBlendMode(ADD).setTint(0xffd890).setAlpha(m.night ? 0.5 : 0.3).setScale(2.6).setDepth(top + 2);
    scene.events.on("update", () => lamp.setPosition(follow.x, follow.y - 10));
  }

  // particles across the whole map
  const P = {
    dust: { tex: "mote", tint: 0xf0d8a8, alpha: { start: 0.5, end: 0 }, scale: { min: 0.2, max: 0.45 }, speedX: { min: 6, max: 18 }, speedY: { min: -3, max: 3 }, lifespan: 7000, frequency: 120 },
    pollen: { tex: "mote", tint: 0xfff4c0, alpha: { start: 0.7, end: 0 }, scale: { min: 0.15, max: 0.3 }, speedX: { min: -4, max: 6 }, speedY: { min: -6, max: 2 }, lifespan: 6000, frequency: 160 },
    fireflies: { tex: "mote", tint: 0xd8ff80, alpha: { start: 0, end: 0.9, ease: "Sine.inOut" }, scale: { min: 0.25, max: 0.4 }, speedX: { min: -5, max: 5 }, speedY: { min: -5, max: 5 }, lifespan: 4000, frequency: 140, blend: ADD },
    embers: { tex: "mote", tint: 0xff8a40, alpha: { start: 1, end: 0 }, scale: { min: 0.15, max: 0.3 }, speedX: { min: -8, max: 8 }, speedY: { min: -22, max: -8 }, lifespan: 5000, frequency: 70, blend: ADD },
    smoke: { tex: "puff", tint: 0x8a7a70, alpha: { start: 0.25, end: 0 }, scale: { min: 0.6, max: 1.4 }, speedX: { min: 4, max: 12 }, speedY: { min: -10, max: -3 }, lifespan: 7000, frequency: 260 }
  }[m.fx];
  if (P) {
    const e = scene.add.particles(0, 0, P.tex, {
      x: { min: 0, max: w }, y: { min: 0, max: h }, lifespan: P.lifespan, frequency: P.frequency, quantity: 1,
      speedX: P.speedX, speedY: P.speedY, alpha: P.alpha, scale: P.scale, tint: P.tint, blendMode: P.blend ?? Phaser.BlendModes.NORMAL
    }).setDepth(top + 3);
    e.fastForward?.(P.lifespan);
  }
  if (m.mist) {
    scene.add.particles(0, 0, "puff", {
      x: { min: 0, max: w }, y: { min: 0, max: 60 }, lifespan: 9000, frequency: 200, speedX: { min: 3, max: 8 },
      alpha: { start: 0, end: 0.3, ease: "Sine.inOut" }, scale: { min: 1.5, max: 3 }, tint: 0xc8d8ff
    }).setDepth(top + 3);
  }
  if (m.birds) {
    scene.time.addEvent({
      delay: 7000, loop: true, callback: () => {
        const y = Phaser.Math.Between(10, h * 0.6);
        for (let i = 0; i < 3; i++) {
          const b = scene.add.image(-10 - i * 9, y + i * 5, "bird").setDepth(top + 4);
          scene.tweens.add({ targets: b, x: w + 40, y: y - 30, duration: 16000, onComplete: () => b.destroy() });
          scene.tweens.add({ targets: b, scaleY: 0.4, yoyo: true, repeat: -1, duration: 180 });
        }
      }
    });
  }

  // light rays and vignette sit on the screen, not the world
  if (m.rays) {
    for (let i = 0; i < 4; i++) {
      const r = scene.add.image(60 + i * 110, -20, "ray").setOrigin(0.5, 0).setScale(1.4 + i * 0.2, 1.5).setRotation(-0.45).setBlendMode(ADD).setAlpha(0.12).setScrollFactor(0).setDepth(top + 5);
      scene.tweens.add({ targets: r, alpha: 0.04, yoyo: true, repeat: -1, duration: 4000 + i * 900, ease: "Sine.inOut" });
    }
  }
  scene.add.image(0, 0, "vignette").setOrigin(0).setScrollFactor(0).setDepth(top + 6).setAlpha(m.night ? 1 : m.dusk ? 0.85 : 0.6);
  return m;
}

/** Painted backdrop for a persuasion battle (480x270). */
export function battleBackdrop(scene, theme, key) {
  makeTextures(scene);
  const m = MOODS[key] ?? MOODS.title;
  const SKY = {
    desert: [0x3a2a46, 0xd08a50], hills: [0x2a3a58, 0xd8a868], city: [0x2c2c48, 0xd89a68],
    samaria: [0x283450, 0xc89060], babylon: [0x141c3a, 0x5a4a8a]
  };
  const [t, b] = SKY[theme] ?? SKY.city;
  const g = scene.add.graphics();
  g.fillGradientStyle(t, t, b, b, 1).fillRect(0, 0, 480, 200);
  for (let i = 0; i < 60; i++) g.fillStyle(0xfff3d0, Math.random() * 0.6 + 0.1).fillRect(Math.random() * 480, Math.random() * 90, 1, 1);
  // sun or moon
  const night = theme === "babylon" || m.night;
  g.fillStyle(night ? 0xf0f0ff : 0xfff0c0, 0.9).fillCircle(380, 60, night ? 12 : 18);
  if (!night) g.fillStyle(0xffe08a, 0.6).fillCircle(380, 60, 22);
  scene.add.image(380, 60, "glow").setScale(3).setAlpha(0.35).setBlendMode(Phaser.BlendModes.ADD).setTint(night ? 0xaabbff : 0xffd080);

  const ridge = (y, amp, col, seed, step = 12) => {
    g.fillStyle(col, 1);
    g.beginPath(); g.moveTo(0, 270);
    for (let x = 0; x <= 480; x += step) g.lineTo(x, y + Math.sin(x / 70 + seed) * amp + Math.sin(x / 23 + seed * 3) * amp * 0.3);
    g.lineTo(480, 270); g.closePath(); g.fillPath();
  };
  const dk = (c, f) => Phaser.Display.Color.IntegerToColor(c).darken(f).color;
  if (theme === "desert") {
    g.fillStyle(dk(b, 45), 1).fillTriangle(140, 200, 260, 40, 380, 200); // Sinai
    g.fillStyle(dk(b, 35), 1).fillTriangle(220, 200, 262, 52, 300, 200);
    ridge(170, 10, dk(b, 30), 1); ridge(190, 6, dk(b, 20), 2);
  } else if (theme === "city") {
    ridge(165, 12, dk(b, 45), 3);
    g.fillStyle(dk(b, 38), 1);
    for (let x = 0; x < 480; x += 60) { g.fillRect(x + 10, 120, 34, 80); for (let k = 0; k < 4; k++) g.fillRect(x + 10 + k * 10, 114, 6, 6); }
    g.fillRect(0, 150, 480, 50);
    ridge(195, 4, dk(b, 25), 4);
  } else if (theme === "babylon") {
    ridge(175, 4, dk(b, 30), 5);
    g.fillStyle(dk(b, 45), 1);
    [[300, 170, 140], [318, 140, 104], [334, 112, 72], [348, 88, 44]].forEach(([x, y, w]) => g.fillRect(x - w / 2 + 40, y, w, 200 - y)); // ziggurat
    for (const x of [60, 110, 430]) { g.fillRect(x, 120, 3, 60); g.fillEllipse(x + 1, 118, 30, 10); }
    g.fillStyle(0x2a4a7a, 0.8).fillRect(0, 186, 480, 14); // river Kevar
  } else {
    ridge(150, 16, dk(b, 45), 6); ridge(172, 10, dk(b, 32), 7);
    g.fillStyle(dk(b, 38), 1);
    for (const x of [70, 150, 410]) { g.fillRect(x, 150, 3, 22); g.fillCircle(x + 1, 146, 10); }
  }
  // the ground the speakers stand on
  g.fillGradientStyle(dk(b, 30), dk(b, 30), dk(b, 55), dk(b, 55), 1).fillRect(0, 180, 480, 90);
  g.fillStyle(0x000000, 0.28).fillEllipse(130, 194, 100, 18).fillEllipse(350, 194, 100, 18);
  for (let i = 0; i < 3; i++) {
    const r = scene.add.image(90 + i * 140, -10, "ray").setOrigin(0.5, 0).setScale(1.6, 1.3).setRotation(-0.35).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.08);
    scene.tweens.add({ targets: r, alpha: 0.02, yoyo: true, repeat: -1, duration: 3500 + i * 700 });
  }
  scene.add.particles(0, 0, "mote", {
    x: { min: 0, max: 480 }, y: { min: 60, max: 260 }, lifespan: 5000, frequency: 150, speedY: { min: -10, max: -3 }, speedX: { min: -4, max: 4 },
    alpha: { start: 0.7, end: 0 }, scale: { min: 0.15, max: 0.35 }, tint: night ? 0xc8d8ff : 0xffe0a0, blendMode: Phaser.BlendModes.ADD
  }).setDepth(5);
  scene.add.image(0, 0, "vignette").setOrigin(0).setDepth(50).setAlpha(0.7);
}
