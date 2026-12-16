import type { AudioRecorderError } from './errors';

export type RecorderState = 'idle' | 'recording' | 'paused' | 'stopped' | 'destroyed';

export type ErrorCode =
  | 'NOT_SUPPORTED'
  | 'NO_DEVICE'
  | 'PERMISSION_DENIED'
  | 'INVALID_STATE'
  | 'NOT_INITIALIZED'
  | 'MAX_DURATION_INVALID'
  | 'UNKNOWN';

export interface WavePayload {
  vol: number;
  waveData: Uint8Array; // 时域波形点阵，透传底层 analyser 数据，1024 点，值域 0 ~ 255（128 为中线）
  duration: number;
}

export interface StopOptions {
  filename?: string;
}

export interface StopResult {
  blob: Blob;
  file: File;
  url: string;
  duration: number;
}

export interface AudioRecorderOptions {
  sampleRate?: number;
  sampleBits?: 8 | 16;
  numChannels?: 1 | 2;
  maxDuration?: number;
  onTimeUpdate?: (duration: number) => void;
  onWaveDataUpdate?: (payload: WavePayload) => void;
  /** 达到 maxDuration 时触发（同步）；此时自动停止已把产物写进 recorder.lastResult。 */
  onMaxReach?: () => void;
  onError?: (error: AudioRecorderError) => void;
}
