// 20 ms PCM16 packets. The owning AudioContext resamples to 16 kHz.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Int16Array(320);
    this.n = 0;
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (channel)
      for (const f of channel) {
        this.frame[this.n++] = Math.round(Math.max(-1, Math.min(1, f)) * 32767);
        if (this.n === 320) {
          this.port.postMessage(this.frame);
          this.n = 0;
        }
      }
    return true;
  }
}
registerProcessor("capture", Capture);
