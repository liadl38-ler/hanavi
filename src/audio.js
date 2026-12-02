// Small WebAudio sound kit: sound effects and a slow generative tune in the
// "Ahava Rabba" mode (a Phrygian-dominant scale heard in much Jewish prayer music).
let ctx = null, master = null, musicGain = null, sfxGain = null;
let muted = false;

function ensure() {
  if (ctx) return true;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.18; musicGain.connect(master);
    sfxGain = ctx.createGain(); sfxGain.gain.value = 0.35; sfxGain.connect(master);
    const delay = ctx.createDelay(); delay.delayTime.value = 0.38;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    delay.connect(fb); fb.connect(delay); delay.connect(musicGain);
    musicGain.echo = delay;
    return true;
  } catch { return false; }
}

export function unlock() {
  if (ensure() && ctx.state === "suspended") ctx.resume();
  if (current?.paused) current.play().catch(() => {});
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.8;
  if (current) fade(current, m ? 0 : 0.55, 300);
}
export const isMuted = () => muted;

function tone(freq, dur, { type = "triangle", vol = 1, when = 0, dest = sfxGain, slide = 0, attack = 0.01 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest);
  if (dest === musicGain && musicGain.echo) g.connect(musicGain.echo);
  o.start(t); o.stop(t + dur + 0.05);
}

export const sfx = {
  blip: () => tone(660 + Math.random() * 60, 0.05, { type: "square", vol: 0.12 }),
  select: () => tone(880, 0.07, { type: "square", vol: 0.18 }),
  step: () => tone(120, 0.04, { type: "triangle", vol: 0.15 }),
  bump: () => tone(90, 0.08, { type: "square", vol: 0.15 }),
  speak: () => { tone(392, 0.25, { vol: 0.35 }); tone(587, 0.35, { vol: 0.3, when: 0.08 }); },
  good: () => [523, 659, 784].forEach((f, i) => tone(f, 0.3, { vol: 0.35, when: i * 0.07 })),
  weak: () => tone(220, 0.35, { type: "sawtooth", vol: 0.15, slide: 0.7 }),
  hurt: () => tone(160, 0.25, { type: "square", vol: 0.25, slide: 0.5 }),
  heal: () => [440, 554, 659, 880].forEach((f, i) => tone(f, 0.4, { vol: 0.25, when: i * 0.09 })),
  gate: () => [294, 370, 440, 587].forEach((f, i) => tone(f, 0.6, { vol: 0.3, when: i * 0.12 })),
  level: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, { type: "square", vol: 0.15, when: i * 0.1 })),
  win: () => [392, 494, 587, 784, 988].forEach((f, i) => tone(f, 0.5, { vol: 0.3, when: i * 0.11 })),
  lose: () => [330, 294, 262, 196].forEach((f, i) => tone(f, 0.5, { vol: 0.25, when: i * 0.18 }))
};

// ── music: pre-rendered tracks (tools/make_music.py) with crossfades ──
const MUSIC_VOL = 0.55;
const tracks = {};
let current = null, currentKey = null;

function track(key) {
  if (!tracks[key]) {
    const a = new Audio(`audio/${key}.ogg`);
    a.loop = key !== "victory";
    a.preload = "auto";
    a.volume = 0;
    tracks[key] = a;
  }
  return tracks[key];
}

function fade(a, to, ms, done) {
  if (!a) return;
  clearInterval(a._fade);
  const from = a.volume, start = performance.now();
  a._fade = setInterval(() => {
    const k = Math.min(1, (performance.now() - start) / ms);
    a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
    if (k >= 1) { clearInterval(a._fade); done?.(); }
  }, 30);
}

/** Switch to a track: chapter id, "title", "battle", "boss" or "epilogue". */
export function music(key = "title") {
  if (key === currentKey && current && !current.paused) return;
  const prev = current;
  if (prev && prev !== tracks[key]) fade(prev, 0, 900, () => prev.pause());
  const next = track(key);
  current = next; currentKey = key;
  if (next.paused) { next.currentTime = 0; next.play().catch(() => {}); }
  fade(next, muted ? 0 : MUSIC_VOL, 1400);
}

/** A short fanfare over the music, which dips while it plays. */
export function jingle(key = "victory") {
  const j = track(key);
  j.currentTime = 0;
  j.volume = muted ? 0 : 0.9;
  if (current) fade(current, muted ? 0 : MUSIC_VOL * 0.25, 300);
  j.play().catch(() => {});
  j.onended = () => current && fade(current, muted ? 0 : MUSIC_VOL, 1200);
}

export function stopMusic() {
  if (current) { const c = current; fade(c, 0, 600, () => c.pause()); }
  current = null; currentKey = null;
}
