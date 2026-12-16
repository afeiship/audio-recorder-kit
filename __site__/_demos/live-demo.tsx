import { useEffect, useRef, useState } from 'react';
import AudioRecorder from '../../src/index';
import type { RecorderState, StopResult, WavePayload } from '../../src/types';
import { Stage, ValuePanel, WaveCanvas } from './stage';

/**
 * 真麦克风录音。需要 secure context（https 或 localhost）+ 用户授权；
 * 没授权时这里会显示 AudioRecorderError 的 code，正好可以看到错误分支。
 */
export function LiveDemo() {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [permission, setPermission] = useState('unknown');
  const [state, setState] = useState<RecorderState>('idle');
  const [duration, setDuration] = useState(0);
  const [vol, setVol] = useState(0);
  const [wave, setWave] = useState<Uint8Array | null>(null);
  const [result, setResult] = useState<StopResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<AudioRecorder | null>(null);

  useEffect(() => {
    setSupported(AudioRecorder.isSupported());
  }, []);

  const getRecorder = (): AudioRecorder => {
    if (!recorderRef.current) {
      recorderRef.current = new AudioRecorder({
        sampleRate: 16000,
        sampleBits: 16,
        numChannels: 1,
        maxDuration: 30_000,
        onTimeUpdate: (ms) => setDuration(ms),
        onWaveDataUpdate: (payload: WavePayload) => {
          setVol(payload.vol);
          setWave(payload.waveData);
        },
        onMaxReach: () => setResult(recorderRef.current?.lastResult ?? null),
        onError: (err) => setError(`${err.code}: ${err.message}`)
      });
    }
    return recorderRef.current;
  };

  const sync = (recorder: AudioRecorder) => {
    setState(recorder.state);
    setDuration(recorder.duration);
  };

  return (
    <Stage label="真麦克风录音（16kHz / 16bit / 单声道，30 秒上限）">
      <div className="demo-row">
        <button
          type="button"
          className="demo-btn"
          onClick={async () => {
            try {
              setPermission(await AudioRecorder.checkPermission());
              setError(null);
            } catch (err: any) {
              setPermission('unknown');
              setError(`${err.code ?? 'UNKNOWN'}: ${err.message ?? String(err)}`);
            }
          }}
        >
          检查麦克风权限
        </button>
        <button
          type="button"
          className="demo-btn demo-btn--primary"
          disabled={state === 'recording' || state === 'paused'}
          onClick={async () => {
            const recorder = getRecorder();
            setError(null);
            setResult(null);
            try {
              await recorder.start();
            } catch {
              // 错误已通过 onError 落到界面上
            }
            sync(recorder);
          }}
        >
          start
        </button>
        <button
          type="button"
          className="demo-btn"
          disabled={state !== 'recording'}
          onClick={() => {
            const recorder = getRecorder();
            try {
              recorder.pause();
            } catch (err: any) {
              setError(err.message);
            }
            sync(recorder);
          }}
        >
          pause
        </button>
        <button
          type="button"
          className="demo-btn"
          disabled={state !== 'paused'}
          onClick={() => {
            const recorder = getRecorder();
            try {
              recorder.resume();
            } catch (err: any) {
              setError(err.message);
            }
            sync(recorder);
          }}
        >
          resume
        </button>
        <button
          type="button"
          className="demo-btn demo-btn--primary"
          disabled={state !== 'recording' && state !== 'paused'}
          onClick={async () => {
            const recorder = getRecorder();
            try {
              setResult(await recorder.stop({ filename: 'demo.wav' }));
            } catch (err: any) {
              setError(err.message);
            }
            sync(recorder);
          }}
        >
          stop
        </button>
        <button
          type="button"
          className="demo-btn demo-btn--danger"
          onClick={async () => {
            const recorder = getRecorder();
            await recorder.destroy();
            setResult(null);
            setWave(null);
            setVol(0);
            sync(recorder);
          }}
        >
          destroy
        </button>
      </div>

      <div className="demo-meta">
        <span>
          isSupported <strong>{String(supported)}</strong>
        </span>
        <span>
          permission <strong>{permission}</strong>
        </span>
        <span>
          state <span className={`demo-tag demo-tag--${state}`}>{state}</span>
        </span>
        <span>
          duration <strong>{(duration / 1000).toFixed(1)}s</strong>
        </span>
        <span>
          vol <strong>{vol}</strong>
        </span>
      </div>

      <div className="demo-meter">
        <div className="demo-meter__bar" style={{ width: `${vol}%` }} />
      </div>

      <WaveCanvas data={wave} />

      {error ? <div className="demo-error">{error}</div> : null}

      <ValuePanel
        title="stop() → { blob, file, url, duration }"
        value={
          result
            ? {
                'file.name': result.file.name,
                'file.size': result.file.size,
                'file.type': result.file.type,
                duration: result.duration,
                'blob.size': result.blob.size,
                url: result.url.slice(0, 40) + '…'
              }
            : '还没停止'
        }
      />

      {result ? <audio className="demo-audio" controls src={result.url} /> : null}

      <div className="demo-hint">
        浏览器只在 <code>https</code> 或 <code>localhost</code> 下给麦克风；被拒绝时
        <code>start()</code> 会 reject 一个 <code>AudioRecorderError</code>，<code>code</code> 是
        <code>PERMISSION_DENIED</code> / <code>NO_DEVICE</code> / <code>NOT_SUPPORTED</code> 之一。
        不想授权麦克风的话，看下面那页用注入假录音器的 demo。
      </div>
    </Stage>
  );
}
