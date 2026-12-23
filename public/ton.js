// Aufnahme, Wiedergabe und Klingeln. Ton wird als µ-law mit 16 kHz übertragen: klein und in jedem Browser gleich.
export const RATE = 16000;

function packe(f) {
  const o = new Uint8Array(f.length);
  for (let i = 0; i < f.length; i++) {
    let s = Math.max(-32635, Math.min(32635, Math.round(f[i] * 32767)));
    const z = s < 0 ? 0x80 : 0; s = Math.abs(s) + 132;
    let e = 7; for (let m = 0x4000; !(s & m) && e > 0; m >>= 1) e--;
    o[i] = ~(z | (e << 4) | ((s >> (e + 3)) & 15)) & 255;
  }
  return o;
}
const TAB = Int16Array.from({ length: 256 }, (_, i) => { const u = ~i & 255, e = (u >> 4) & 7, t = ((((u & 15) << 3) + 132) << e) - 132; return u & 128 ? -t : t; });

export function wav(ulaw) {
  const n = ulaw.length, b = new DataView(new ArrayBuffer(44 + n * 2)), t = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  t(0, "RIFF"); b.setUint32(4, 36 + n * 2, true); t(8, "WAVEfmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, RATE, true); b.setUint32(28, RATE * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); t(36, "data"); b.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, TAB[ulaw[i]], true);
  return new Blob([b.buffer], { type: "audio/wav" });
}

let ctx = null;
export function audio() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

export class Mikro {
  async an(beiStueck) {
    const a = audio();
    this.strom = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (!a.pkGeladen) { await a.audioWorklet.addModule("/ton-worklet.js"); a.pkGeladen = true; }
    if (a.state !== "running") await a.resume();
    this.q = a.createMediaStreamSource(this.strom);
    this.w = new AudioWorkletNode(a, "aufnahme", { numberOfInputs: 1, numberOfOutputs: 1 });
    this.w.port.onmessage = (e) => { beiStueck(packe(e.data)); };
    this.q.connect(this.w); this.w.connect(a.destination); // Ausgabe ist stumm, hält aber den Knoten in Safari am Laufen
  }
  aus() { this.strom?.getTracks().forEach((t) => t.stop()); try { this.q?.disconnect(); this.w?.disconnect(); } catch {} this.w = this.q = this.strom = null; }
}

export function klingel(art = "frage") {
  try {
    const a = audio(), t = a.currentTime + 0.02;
    (art === "gut" ? [[784, 0], [1047, 0.1]] : [[587, 0], [880, 0.13]]).forEach(([f, s]) => {
      const o = a.createOscillator(), g = a.createGain(); o.type = "triangle"; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + s); g.gain.linearRampToValueAtTime(0.16, t + s + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + s + 0.3);
      o.connect(g).connect(a.destination); o.start(t + s); o.stop(t + s + 0.32);
    });
    navigator.vibrate?.(120);
  } catch {}
}
