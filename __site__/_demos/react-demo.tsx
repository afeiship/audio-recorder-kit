import { useRef, useState } from 'react';
import {
  AudioRecorderProvider,
  usePermission,
  useRecorderState,
  useWaveform
} from '../../src/react';
import { Stage, ValuePanel, WaveCanvas } from './stage';

function Panel() {
  const { state, duration, error, start, pause, resume, stop, destroy } = useRecorderState();
  const { waveData, vol } = useWaveform({ state: true });
  const { status, refresh } = usePermission();
  const [fileName, setFileName] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);

  const onStop = async () => {
    try {
      const result = await stop({ filename: 'react-demo.wav' });
      setFileName(`${result.file.name} · ${result.file.size} bytes`);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = result.url;
      setAudioUrl(result.url);
    } catch {
      // error 已经在 context 里
    }
  };

  return (
    <>
      <div className="demo-row">
        <button type="button" className="demo-btn" onClick={() => void refresh()}>
          权限：{status}
        </button>
        <button
          type="button"
          className="demo-btn demo-btn--primary"
          disabled={state === 'recording' || state === 'paused'}
          onClick={() => void start()}
        >
          start
        </button>
        <button
          type="button"
          className="demo-btn"
          disabled={state !== 'recording'}
          onClick={() => pause()}
        >
          pause
        </button>
        <button
          type="button"
          className="demo-btn"
          disabled={state !== 'paused'}
          onClick={() => resume()}
        >
          resume
        </button>
        <button
          type="button"
          className="demo-btn demo-btn--primary"
          disabled={state !== 'recording' && state !== 'paused'}
          onClick={() => void onStop()}
        >
          stop
        </button>
        <button type="button" className="demo-btn demo-btn--danger" onClick={() => void destroy()}>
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

      <WaveCanvas data={waveData} />

      {error ? <div className="demo-error">{error.code}: {error.message}</div> : null}

      <ValuePanel
        title="context 状态"
        value={{
          state,
          duration,
          'error.code': error?.code ?? null,
          'lastFile': fileName,
          'audioUrl': audioUrl ? audioUrl.slice(0, 36) + '…' : null
        }}
      />

      {audioUrl ? <audio className="demo-audio" controls src={audioUrl} /> : null}

      <div className="demo-hint">
        <code>useWaveform()</code> 默认只给 ref（不触发重渲染），这里传
        <code>{' { state: true }'}</code> 才把波形变成 React state —— 每秒 10 次 setState，
        只适合演示或低频刷新。真实项目里用 <code>waveDataRef</code> 在 canvas 里自绘。
      </div>
    </>
  );
}

export function ReactDemo() {
  return (
    <Stage label="AudioRecorderProvider + useRecorderState / useWaveform / usePermission">
      <AudioRecorderProvider
        sampleRate={16000}
        sampleBits={16}
        numChannels={1}
        maxDuration={30_000}
      >
        <Panel />
      </AudioRecorderProvider>
    </Stage>
  );
}
