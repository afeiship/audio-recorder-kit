/**
 * 文档站用的「假录音器」：形状与 js-audio-recorder 的 Recorder 一致，
 * 用定时器合成正弦波，所以不需要麦克风也能演示状态机与波形渲染。
 */

type ProgressPayload = { duration: number; fileSize: number; vol: number };

const TICK_MS = 100;

/** 合成一段 WAV（16kHz / 16bit / 单声道），让 stop() 的产物真的可以播放。 */
export function makeWavBlob(seconds = 1.5, freq = 440): Blob {
  const rate = 16000;
  const total = Math.floor(rate * seconds);
  const buffer = new ArrayBuffer(44 + total * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + total * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, total * 2, true);

  for (let i = 0; i < total; i += 1) {
    const t = i / rate;
    const envelope = Math.min(1, t / 0.02, (seconds - t) / 0.05);
    const sample = Math.sin(2 * Math.PI * freq * t) * 0.3 * envelope;
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export class FakeRecorder {
  config: { sampleRate?: number; sampleBits?: number; numChannels?: number };
  onprogress: ((payload: ProgressPayload) => void) | null = null;
  onprocess: ((duration: number) => void) | null = null;

  calls: string[] = [];
  private timer: number | null = null;
  private elapsed = 0;
  private tick = 0;
  private wave = new Uint8Array(1024).fill(128);

  constructor(config: FakeRecorder['config'] = {}) {
    this.config = config;
  }

  private readonly loop = () => {
    this.tick += 1;
    this.elapsed += TICK_MS;

    // 合成波形：一条会呼吸的正弦 + 少量噪声
    const amplitude = 70 + 45 * Math.sin(this.tick / 6);
    for (let i = 0; i < this.wave.length; i += 1) {
      const sample = Math.sin((i / this.wave.length) * Math.PI * 8 + this.tick / 3);
      this.wave[i] = Math.max(0, Math.min(255, 128 + sample * amplitude + (Math.random() - 0.5) * 12));
    }

    this.onprogress?.({
      duration: this.elapsed / 1000,
      fileSize: this.elapsed * 32,
      vol: Math.round(40 + 55 * Math.abs(Math.sin(this.tick / 5)))
    });
  };

  async start(): Promise<void> {
    this.calls.push('start');
    this.elapsed = 0;
    this.tick = 0;
    this.timer = setInterval(this.loop, TICK_MS) as unknown as number;
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  pause(): void {
    this.calls.push('pause');
    this.clearTimer();
  }

  resume(): void {
    this.calls.push('resume');
    if (this.timer === null) {
      this.timer = setInterval(this.loop, TICK_MS) as unknown as number;
    }
  }

  stop(): void {
    this.calls.push('stop');
    this.clearTimer();
  }

  async destroy(): Promise<void> {
    this.calls.push('destroy');
    this.clearTimer();
  }

  getRecordAnalyseData(): Uint8Array {
    return this.wave;
  }

  getWAVBlob(): Blob {
    return makeWavBlob(Math.max(0.5, Math.min(3, this.elapsed / 1000)));
  }
}
