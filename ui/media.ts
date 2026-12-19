import { session, type Row } from "./types";

export async function capture(stream: MediaStream, frame: (pcm: Int16Array) => void) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  try {
    await ctx.audioWorklet.addModule("/capture.js");
    const work = new AudioWorkletNode(ctx, "capture", { channelCount: 1, channelCountMode: "explicit" });
    work.port.onmessage = (e) => frame(e.data);
    ctx.createMediaStreamSource(stream).connect(work).connect(ctx.destination);
    await ctx.resume();
    return () => {
      work.port.close();
      work.disconnect();
      void ctx.close();
    };
  } catch (err) {
    void ctx.close();
    throw err;
  }
}
export const release = (s?: MediaStream) => s?.getTracks().forEach((t) => t.stop());
export const microphone = () =>
  navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
  });
function packet(tag: number, samples: number, size: number, key = false) {
  const buf = new Uint8Array(size + (tag === 0 ? 1 : tag === 7 ? 9 : 10));
  buf[0] = tag;
  if (tag) new DataView(buf.buffer).setBigUint64(1, BigInt(samples), true);
  if (tag === 5 || tag === 6) buf[9] = key ? 1 : 0;
  return buf;
}

type Chunk = { node: AudioBufferSourceNode; start: number; meta: Row };
class Playback {
  ctx = new AudioContext();
  private analyser = this.ctx.createAnalyser();
  private frame = 0;
  private animate() {
    const samples = new Float32Array(256);
    const tick = () => {
      this.analyser.getFloatTimeDomainData(samples);
      const amplitude = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);
      document.documentElement.style.setProperty("--jaw", String(Math.min(1.22, 0.14 + amplitude * 9)));
      this.frame = this.queue.length ? requestAnimationFrame(tick) : 0;
    };
    tick();
  }
  close() {
    cancelAnimationFrame(this.frame);
    for (const c of this.queue) c.node.onended = null;
    this.queue = [];
    void this.ctx.close();
  }
  queue: Chunk[] = [];
  done = new Map<string, Row>();
  end = 0;
  meta: Row = {};
  send: (data: Row) => void;
  speak: (speaking: boolean) => void;
  constructor(send: (data: Row) => void, speak: (s: boolean) => void) {
    this.send = send;
    this.speak = speak;
    this.analyser.fftSize = 256;
    this.analyser.connect(this.ctx.destination);
  }
  audio(data: ArrayBuffer) {
    const pcm = new Int16Array(data),
      buf = this.ctx.createBuffer(1, pcm.length, 48000);
    buf.copyToChannel(
      Float32Array.from(pcm, (n) => n / 32768),
      0,
    );
    const node = this.ctx.createBufferSource();
    node.buffer = buf;
    node.connect(this.analyser);
    const start = Math.max(this.ctx.currentTime, this.end);
    const meta = this.meta;
    this.end = start + buf.duration;
    this.queue.push({ node, start, meta });
    if (!this.frame) this.animate();
    this.speak(true);
    node.onended = () => {
      this.queue = this.queue.filter((c) => c.node !== node);
      this.send({
        action: "playback.chunk.completed",
        run_id: meta.run_id,
        turn_id: meta.turn_id,
        chunk_id: meta.chunk_id,
      });
      this.finish(meta.run_id);
      if (!this.queue.length) this.speak(false);
    };
    node.start(start);
  }
  finish(id: string) {
    const info = this.done.get(id);
    if (info && !this.queue.some((c) => c.meta.run_id === id)) {
      this.send({ action: "playback.completed", run_id: id, turn_id: info.turn_id });
      this.done.delete(id);
    }
  }
  stop({ run_id, turn_id }: Row) {
    const chunks = this.queue.filter((c) => c.meta.run_id === run_id);
    for (const c of chunks) {
      c.node.onended = null;
      c.node.stop();
    }
    this.queue = this.queue.filter((c) => c.meta.run_id !== run_id);
    this.done.delete(run_id);
    if (!this.queue.length) {
      this.end = 0;
      this.speak(false);
    }
    const played = chunks.length
      ? Math.max(0, Math.min(chunks[0].node.buffer!.duration, this.ctx.currentTime - chunks[0].start))
      : 0;
    this.send({ action: "playback.stopped", run_id, turn_id, played_audio_ms: Math.round(played * 1000) });
  }
}
export class Live {
  ws!: WebSocket;
  player!: Playback;
  mic?: MediaStream;
  stopMic?: () => void;
  stopVideo?: () => void;
  samples = 0;
  private quietFrames = 0;
  private muted = false;
  private lastLevel = -1;
  private lastSilent = false;
  lastError = "";
  closed = false;
  config?: Row;
  emit: (event: Row) => void;
  timeout!: number;
  constructor(
    emit: (event: Row) => void,
    demo: boolean,
    interpret: boolean,
    opening: string,
    announcement?: number,
    preview?: Row,
  ) {
    const outputOnly = !!(announcement || preview);
    this.emit = emit;
    let attempted = false;
    const connect = () => {
      if (this.closed) return;
      let established = false;
      this.player = new Playback(
        (data) => {
          this.send(data);
          if (outputOnly && data.action === "playback.completed") this.close();
        },
        (speaking) => emit({ speaking }),
      );
      const ws = (this.ws = new WebSocket("ws://" + location.host + "/live"));
      ws.binaryType = "arraybuffer";
      this.timeout = window.setTimeout(() => {
        emit({ error: "Connection timed out" });
        this.close();
      }, 30000);
      ws.onopen = () =>
        this.send({
          session,
          interpret,
          opening: attempted ? "" : opening,
          announcement,
          preview,
          zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
      ws.onclose = () => {
        if (!this.closed) {
          if (established && !attempted && !outputOnly && !demo && !document.hidden) {
            attempted = true;
            this.releaseMedia();
            this.samples = 0;
            this.lastError = "";
            emit({
              ready: false,
              status: "Reconnecting…",
              speaking: false,
              draft: "",
              level: 0,
              silent: false,
            });
            this.timeout = window.setTimeout(connect, 1800);
            return;
          }
          emit({ error: this.lastError || "Disconnected. Start a new call to reconnect." });
          this.close();
        }
      };
      ws.onmessage = async (e) => {
        if (this.closed) return;
        if (e.data instanceof ArrayBuffer) {
          this.player.audio(e.data);
          return;
        }
        const { action, data, message, video } = JSON.parse(e.data);
        if (action === "ready") {
          this.config = video;
          try {
            if (!demo && !outputOnly) {
              this.mic = await microphone();
              if (this.closed) {
                release(this.mic);
                return;
              }
              if (this.muted) this.mute(true);
              const stop = await capture(this.mic, (pcm) => this.push(pcm, 0));
              if (this.closed) {
                stop();
                return;
              }
              this.stopMic = stop;
              this.mic.getAudioTracks()[0].onended = () => this.close();
            }
            established = true;
            if (!outputOnly) clearTimeout(this.timeout);
            emit({ status: interpret ? "Interpret" : "Listening", ready: true });
          } catch {
            emit({ error: "Check your microphone and its permissions." });
            this.close();
          }
        }
        if (action === "notice") {
          emit({ error: message });
          this.lastError = message;
        }
        if (action === "response.audio.context") this.player.meta = data;
        if (action === "response.audio.done") {
          this.player.done.set(data.run_id, data);
          this.player.finish(data.run_id);
        }
        if (action === "response.audio.stop") this.player.stop(data);
        if (action.endsWith("transcript.updated")) emit({ draft: data.text });
        if (
          action.endsWith("transcript.done") ||
          action.endsWith("transcript.revised") ||
          action === "response.interrupted"
        )
          emit({ draft: "", reload: true });
        if (
          action === "input.speech.started" ||
          action === "session.resumed" ||
          action === "response.audio.done"
        )
          emit({ status: "Listening" });
        if (action === "input.speech.stopped") emit({ status: "Thinking" });
        if (action === "session.paused") emit({ status: "On standby · Speak to wake" });
        if (action === "session.closing") emit({ status: "Call ending soon. Reconnect to continue." });
      };
    };
    connect();
  }
  send(data: Row) {
    if (this.ws.readyState === 1) this.ws.send(JSON.stringify(data));
  }
  mute(muted: boolean) {
    if (!this.mic) return;
    for (const track of this.mic.getAudioTracks()) track.enabled = !muted;
    this.muted = muted;
    this.quietFrames = 0;
    this.lastLevel = -1;
    this.lastSilent = false;
    this.emit({ muted, silent: false, level: 0 });
  }
  push(pcm: Int16Array, tag: number) {
    if (this.ws.readyState !== 1) return;
    const bytes = packet(tag, this.samples, pcm.byteLength);
    bytes.set(new Uint8Array(pcm.buffer), tag ? 9 : 1);
    if (!tag) {
      this.samples += pcm.length;
      if (!this.muted) {
        let peak = 0;
        for (const value of pcm) peak = Math.max(peak, Math.abs(value));
        this.quietFrames = peak < 8 ? this.quietFrames + 1 : 0;
        if (this.samples % 3200 === 0 || this.quietFrames === 300) {
          const level = Math.min(5, Math.round(Math.sqrt(peak / 15000) * 5));
          const silent = this.quietFrames >= 300;
          if (this.lastLevel !== level || this.lastSilent !== silent) {
            this.lastSilent = silent;
            this.emit({ level, silent });
            this.lastLevel = level;
          }
        }
      }
    }
    this.ws.send(bytes);
  }
  private requestingVideo = false;
  async video(source: "camera" | "screen", audio = false) {
    if (this.requestingVideo || this.stopVideo) return;
    const cfg = this.config;
    if (cfg?.codec !== "vp8") throw Error("Video is unavailable on this connection.");
    this.requestingVideo = true;
    let stream: MediaStream;
    try {
      stream =
        source === "camera"
          ? await navigator.mediaDevices.getUserMedia({ video: true })
          : await navigator.mediaDevices.getDisplayMedia({ video: true, audio });
    } finally {
      this.requestingVideo = false;
    }
    if (this.closed || this.ws.readyState !== 1) {
      release(stream);
      return;
    }
    const el = document.createElement("video");
    el.muted = true;
    el.srcObject = stream;
    let timer: number | undefined, encoder: VideoEncoder | undefined, stopSound: (() => void) | undefined;
    const stop = () => {
      if (this.stopVideo !== stop) return;
      this.stopVideo = undefined;
      clearInterval(timer);
      stopSound?.();
      release(stream);
      el.srcObject = null;
      if (encoder?.state === "configured") encoder.close();
      this.send({ action: "video.state", source, enabled: false });
      this.emit({ sharing: "" });
    };
    this.stopVideo = stop;
    stream.getVideoTracks()[0].onended = stop;
    const fail = (e: Error) => {
      if (this.stopVideo !== stop) return;
      stop();
      this.emit({ error: e.message });
    };
    try {
      await el.play();
      if (this.stopVideo !== stop) return;
      const canvas = document.createElement("canvas"),
        ctx = canvas.getContext("2d")!;
      const scale = Math.min(1, cfg.max_long_side / Math.max(el.videoWidth, el.videoHeight));
      canvas.width = Math.floor((el.videoWidth * scale) / 2) * 2;
      canvas.height = Math.floor((el.videoHeight * scale) / 2) * 2;
      const fps = Math.min(cfg.fps, 5);
      encoder = new VideoEncoder({
        error: fail,
        output: (chunk) => {
          if (this.stopVideo !== stop || this.ws.readyState !== 1) return;
          const buf = packet(
            source === "camera" ? 5 : 6,
            Math.round(chunk.timestamp * 0.016),
            chunk.byteLength,
            chunk.type === "key",
          );
          chunk.copyTo(buf.subarray(10));
          this.ws.send(buf);
        },
      });
      encoder.configure({
        codec: "vp8",
        width: canvas.width,
        height: canvas.height,
        framerate: fps,
        bitrate: cfg.bitrate_kbps * 1000,
        latencyMode: "realtime",
      });
      const withSound = source === "screen" && audio && !!stream.getAudioTracks().length;
      this.send({
        action: "video.state",
        source,
        enabled: true,
        ...(source === "screen" ? { audio: withSound } : {}),
      });
      if (withSound) {
        stopSound = await capture(stream, (pcm) => this.push(pcm, 7));
        if (this.stopVideo !== stop) {
          stopSound();
          return;
        }
      }
      if (audio && !withSound) this.emit({ error: "System audio unavailable. Sharing video only." });
      let frame = 0;
      timer = window.setInterval(() => {
        if (!encoder || encoder.encodeQueueSize > 1) return;
        ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
        const image = new VideoFrame(canvas, { timestamp: Math.round(this.samples * 62.5) });
        encoder.encode(image, { keyFrame: frame++ % (fps * 2) === 0 });
        image.close();
      }, 1000 / fps);
      this.emit({ sharing: source });
    } catch (e) {
      fail(e as Error);
    }
  }
  private releaseMedia() {
    this.stopVideo?.();
    this.stopMic?.();
    this.stopMic = undefined;
    release(this.mic);
    this.mic = undefined;
    this.player.close();
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timeout);
    this.releaseMedia();
    this.send({ action: "session.close" });
    this.ws.close();
    this.emit({ end: true });
  }
}
