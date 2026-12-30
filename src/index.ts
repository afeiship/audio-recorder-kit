import Recorder from 'js-audio-recorder';
import { supportsMediaDevices } from 'media-devices';
import { beginAudioCapture } from './audio-session';
import { AudioRecorderError, mapDOMExceptionToErrorCode } from './errors';
import type {
  AudioRecorderOptions,
  RecorderState,
  StopOptions,
  StopResult,
} from './types';

export * from './audio-session';
export * from './types';
export * from './errors';

export interface AudioRecorderInternalOptions extends AudioRecorderOptions {
  _createRecorder?: (config: any) => Recorder;
  _supportsMediaDevices?: () => boolean;
}

function isRecordingSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const hasAudioContext = !!(window.AudioContext || (window as any).webkitAudioContext);
  return supportsMediaDevices() && hasAudioContext;
}

async function checkRecordingPermission(): Promise<'granted' | 'denied' | 'prompt'> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
    throw new AudioRecorderError('NOT_SUPPORTED', 'MediaDevices API not supported');
  }

  if (navigator.permissions && navigator.permissions.query) {
    try {
      const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      return status.state as 'granted' | 'denied' | 'prompt';
    } catch {
      // Some browsers cannot query microphone permission; fall through to getUserMedia probe
    }
  }

  // 探测本身也是一次采集：宿主可能已把会话钉在 playback，先切到采集类别再问权限
  const release = beginAudioCapture();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return 'granted';
  } catch (err) {
    const code = mapDOMExceptionToErrorCode(err);
    if (code === 'PERMISSION_DENIED') return 'denied';
    throw new AudioRecorderError(code, 'Permission check failed', err);
  } finally {
    release();
  }
}

class AudioRecorder {
  static isSupported: typeof isRecordingSupported;
  static checkPermission: typeof checkRecordingPermission;

  private _state: RecorderState = 'idle';
  private _duration: number = 0;
  private _lastResult: StopResult | null = null;
  private _isAutoStopping = false;
  private _recorder: Recorder | null = null;
  /** 采集期间持有：把会话类别恢复成开始录音前的值 */
  private _releaseCapture: (() => void) | null = null;
  private _options: AudioRecorderOptions;
  private _createRecorder: (config: any) => Recorder;
  private _supportsMediaDevices: () => boolean;

  constructor(options: AudioRecorderInternalOptions = {}) {
    if (options.maxDuration !== undefined) {
      if (!Number.isFinite(options.maxDuration) || options.maxDuration <= 0) {
        throw new AudioRecorderError(
          'MAX_DURATION_INVALID',
          `maxDuration must be a positive finite number, got: ${options.maxDuration}`
        );
      }
    }

    const { _createRecorder, _supportsMediaDevices, ...publicOptions } = options;
    this._options = publicOptions;
    this._createRecorder = _createRecorder || ((cfg) => new Recorder(cfg));
    this._supportsMediaDevices =
      _supportsMediaDevices || (() => AudioRecorder.isSupported());
  }

  get state(): RecorderState {
    return this._state;
  }

  get duration(): number {
    return this._duration;
  }

  /** 最近一次 stop()（含 maxDuration 自动停止）的产物；没录过为 null。 */
  get lastResult(): StopResult | null {
    return this._lastResult;
  }

  async start(): Promise<void> {
    if (this._state !== 'idle' && this._state !== 'stopped') {
      throw new AudioRecorderError('INVALID_STATE', `Cannot start when state is ${this._state}`);
    }
    if (!this._supportsMediaDevices()) {
      throw new AudioRecorderError('NOT_SUPPORTED', 'Recording is not supported in this browser');
    }

    this._duration = 0;
    this._isAutoStopping = false;

    // Free the previous session's AudioContext + MediaStream (upstream stop() alone keeps them alive)
    if (this._recorder) {
      try {
        await this._recorder.destroy();
      } catch {
        // ignore cleanup errors from previous session
      }
      this._recorder = null;
    }

    // 采集类别必须在创建 AudioContext / getUserMedia 之前落定：
    // iOS 只按调用当时的 audioSession 类别判断能否采集。
    const release = beginAudioCapture();

    try {
      this._recorder = this._createRecorder({
        sampleRate: this._options.sampleRate ?? 16000,
        sampleBits: this._options.sampleBits ?? 16,
        numChannels: this._options.numChannels ?? 1,
      });
      this._attachRecorderHooks(this._recorder);

      await this._recorder.start();
      this._state = 'recording';
      this._releaseCapture = release;
    } catch (err) {
      // Upstream may have created an AudioContext before failing; release it
      try {
        await this._recorder?.destroy();
      } catch {
        // ignore cleanup errors on the failed instance
      }
      this._recorder = null;
      release();
      const code = mapDOMExceptionToErrorCode(err);
      const wrapped = new AudioRecorderError(code, `Failed to start recording: ${code}`, err);
      this._options.onError?.(wrapped);
      throw wrapped;
    }
  }

  /** 释放会话类别（幂等）：调麦克风一释放就恢复宿主原来的类别 */
  private _endCapture(): void {
    this._releaseCapture?.();
    this._releaseCapture = null;
  }

  pause(): void {
    if (this._state !== 'recording') {
      throw new AudioRecorderError('INVALID_STATE', `Cannot pause when state is ${this._state}`);
    }
    this._recorder?.pause();
    this._state = 'paused';
  }

  resume(): void {
    if (this._state !== 'paused') {
      throw new AudioRecorderError('INVALID_STATE', `Cannot resume when state is ${this._state}`);
    }
    this._recorder?.resume();
    this._state = 'recording';
  }

  async stop(options?: StopOptions): Promise<StopResult> {
    if (this._state !== 'recording' && this._state !== 'paused') {
      throw new AudioRecorderError('INVALID_STATE', `Cannot stop when state is ${this._state}`);
    }
    if (!this._recorder) {
      throw new AudioRecorderError('NOT_INITIALIZED', 'Recorder instance not initialized');
    }

    this._recorder.stop();
    this._state = 'stopped';
    // 流已经停了：这时才把宿主原来的会话类别还回去
    this._endCapture();

    const blob = this._recorder.getWAVBlob();
    const filename = options?.filename || `record_${Date.now()}.wav`;
    const file = new File([blob], filename, { type: 'audio/wav' });
    const url =
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(blob)
        : '';

    const result = { blob, file, url, duration: this._duration };
    // 记为最后一次产物：自动停止（maxDuration）时调用方只有从这里才能拿到音频
    this._lastResult = result;
    return result;
  }

  async destroy(): Promise<void> {
    if (this._state === 'destroyed') return;
    if (this._recorder) {
      if (this._state === 'recording' || this._state === 'paused') {
        try {
          this._recorder.stop();
        } catch {
          // ignore stop errors during destroy
        }
      }
      try {
        await this._recorder.destroy();
      } catch {
        // ignore cleanup errors
      }
      this._recorder = null;
    }
    this._endCapture();
    this._options = {};
    this._state = 'destroyed';
  }

  private _attachRecorderHooks(recorder: Recorder): void {
    recorder.onprogress = (payload) => {
      if (this._state !== 'recording' || this._isAutoStopping) return;

      // upstream duration is in SECONDS; public contract is milliseconds
      this._duration = Math.round(payload.duration * 1000);
      this._options.onTimeUpdate?.(this._duration);

      const waveData = recorder.getRecordAnalyseData?.() ?? new Uint8Array(1024).fill(128);
      this._options.onWaveDataUpdate?.({
        vol: Math.min(100, Math.max(0, Math.round(payload.vol || 0))),
        waveData,
        duration: this._duration,
      });

      if (this._options.maxDuration && this._duration >= this._options.maxDuration) {
        this._isAutoStopping = true;
        // 先跑 stop（同步段会写好 lastResult），再同步通知 onMaxReach：
        // 此时 state 已是 stopped，调用方只能通过 lastResult 拿这段录音。
        this.stop().catch((err) => {
          this._options.onError?.(err as AudioRecorderError);
        });
        this._options.onMaxReach?.();
      }
    };
  }
}

// Attach statics explicitly so transpilers that misclassify `static` members
// still expose them on the constructor rather than the prototype.
AudioRecorder.isSupported = isRecordingSupported;
AudioRecorder.checkPermission = checkRecordingPermission;

// Named + default export: the named binding survives CommonJS namespace
// wrapping, while the default stays compatible with default imports.
export { AudioRecorder };
export default AudioRecorder;
