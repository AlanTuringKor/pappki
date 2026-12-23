// Nimmt Ton auf und rechnet ihn auf 16 kHz herunter. Läuft im Audio-Thread.
class Aufnahme extends AudioWorkletProcessor {
  constructor() { super(); this.v = sampleRate / 16000; this.p = 0; this.sum = 0; this.n = 0; this.b = new Float32Array(3200); this.i = 0; }
  process(ein) {
    const k = ein[0][0];
    if (k) for (let j = 0; j < k.length; j++) {
      this.sum += k[j]; this.n++; this.p++;
      if (this.p >= this.v) {
        this.b[this.i++] = this.sum / this.n; this.p -= this.v; this.sum = 0; this.n = 0;
        if (this.i === this.b.length) { this.port.postMessage(this.b.slice()); this.i = 0; }
      }
    }
    return true;
  }
}
registerProcessor("aufnahme", Aufnahme);
