// Entrega o microfone em blocos de 1600 amostras (0,1 s a 16 kHz) para o detector local.
class Ear extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(1600); this.n = 0; }
  process(inputs) {
    const c = inputs[0]?.[0]; if (!c) return true;
    for (let i = 0; i < c.length; i++) { this.b[this.n++] = c[i]; if (this.n === 1600) { this.port.postMessage(this.b); this.b = new Float32Array(1600); this.n = 0; } }
    return true;
  }
}
registerProcessor('nexus-ear', Ear);
