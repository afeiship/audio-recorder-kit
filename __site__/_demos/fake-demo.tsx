import { useMemo, useRef, useState } from 'react';
import AudioRecorder from '../../src/index';
import type { StopResult, WavePayload } from '../../src/types';
import { FakeRecorder } from './fake-recorder';
import { Stage, ValuePanel, WaveCanvas } from './stage';

/**
 * 用注入的假录音器跑完整状态机：不需要麦克风，也不受权限弹窗影响，
 * 但走的是库真实的 start / pause / resume / stop / destroy 逻辑。
 */
export function FakeDemo() {
  const [state, setState] = useState('idle');
  const [duration, setDuration] = useState(0);
  const [vol, setVol] = useState(0);
  const [wave, setWave] = useState<Uint8Array | null>(null);
  const [result, setResult] = useState<StopResult | null>(null);
  const [maxReached, setMaxReached] = useState(false);
  const fakeRef = useRef<FakeRecorder | null>(null);

  const recorder = useMemo(() => {
    const instance: AudioRecorder = new AudioRecorder({
      maxDuration: 6000,
      onTimeUpdate: (ms) => setDuration(ms),
      onWaveDataUpdate: (payload: WavePayload) => {
        setVol(payload.vol);
        setWave(payload.waveData);
      },
      onMaxReach: () => {
        // 自动停止：音频不在返回值里，从 lastResult 取
        setMaxReached(true);
        setResult(instance.lastResult);
        setState(instance.state);
      },
      _supportsMediaDevices: () => true,
      _createRecorder: (config) => {
        const fake = new FakeRecorder(config);
        fakeRef.current = fake;
        return fake as any;
      }
    });
    return instance;
  }, []);

  const sync = () => {
    setState(recorder.state);
    setDuration(recorder.duration);
  };

  const run = (fn: () => void | Promise<unknown>) => {
    try {
      const out = fn();
      if (out && typeof (out as Promise<unknown>).then === 'function') {
        void (out as Promise<unknown>).finally(sync);
      } else {
        sync();
      }
    } catch (error) {
      setState(recorder.state);
      throw error;
    }
  };

  return (
    <Stage label="注入 FakeRecorder：完整状态机（6 秒自动停止）">
      <div className="demo-row">
        <button
          type="button"
          className="demo-btn demo-btn--primary"
          disabled={state === 'recording' || state === 'paused'}
          onClick={() =>
            run(async () => {
              setMaxReached(false);
              setResult(null);
              await recorder.start();
            })
          }
        >
          start
        </button>
        <button
          type="button"
          className="demo-btn"
          disabled={state !== 'recording'}
          onClick={() => run(() => recorder.pause())}
        >
          pause
        </button>
        <button
          type="button"
          className="demo-btn"
          disabled={state !== 'paused'}
          onClick={() => run(() => recorder.resume())}
        >
          resume
        </button>
        <button
          type="button"
          className="demo-btn demo-btn--primary"
          disabled={state !== 'recording' && state !== 'paused'}
          onClick={() => run(async () => setResult(await recorder.stop({ filename: 'demo.wav' })))}
        >
          stop
        </button>
        <button
          type="button"
          className="demo-btn demo-btn--danger"
          onClick={() =>
            run(async () => {
              await recorder.destroy();
              setResult(null);
              setWave(null);
              setVol(0);
            })
          }
        >
          destroy
        </button>
      </div>

      <div className="demo-meta">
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

      <ValuePanel
        title="stop() 的产物"
        value={
          result
            ? {
                'file.name': result.file.name,
                'file.size': result.file.size,
                'file.type': result.file.type,
                duration: result.duration,
                'blob.size': result.blob.size,
                'url.startsWith': result.url.slice(0, 22) + '…'
              }
            : maxReached
              ? '已达 maxDuration（6s）自动停止，产物从 recorder.lastResult 取到'
              : '还没 stop'
        }
      />

      {result ? <audio className="demo-audio" controls src={result.url} /> : null}

      <div className="demo-hint">
        这里通过构造参数 <code>_createRecorder</code> 注入了假录音器（内部解构后会从公开 options 里剔掉），
        所以跑的是真实状态机、真实时长换算（毫秒）、真实 <code>maxDuration</code> 自动停止，只是声音是合成的。
      </div>
    </Stage>
  );
}
