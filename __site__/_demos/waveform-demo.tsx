import { useEffect, useRef, useState } from 'react';
import { WaveCanvas, Stage } from './stage';

/**
 * 只演示「回调载荷 + 画法」：自己合成 1024 点时域数据，
 * 不碰麦克风，用来解释 waveData / vol / duration 三个字段的关系。
 */
export function WaveformDemo() {
  const [running, setRunning] = useState(false);
  const [amplitude, setAmplitude] = useState(70);
  const [wave, setWave] = useState<Uint8Array | null>(null);
  const [vol, setVol] = useState(0);
  const [duration, setDuration] = useState(0);
  const tickRef = useRef(0);
  const ampRef = useRef(amplitude);
  ampRef.current = amplitude;

  useEffect(() => {
    if (!running) return;

    const timer = setInterval(() => {
      tickRef.current += 1;
      const tick = tickRef.current;
      const data = new Uint8Array(1024);
      for (let i = 0; i < data.length; i += 1) {
        const sample = Math.sin((i / data.length) * Math.PI * 8 + tick / 3);
        data[i] = Math.max(0, Math.min(255, 128 + sample * ampRef.current));
      }
      setWave(data);
      setVol(Math.round((ampRef.current / 100) * 100));
      setDuration((prev) => prev + 100);
    }, 100);

    return () => clearInterval(timer);
  }, [running]);

  return (
    <Stage label="onWaveDataUpdate({ vol, waveData, duration })">
      <div className="demo-row">
        <button
          type="button"
          className="demo-btn demo-btn--primary"
          onClick={() => setRunning((prev) => !prev)}
        >
          {running ? '暂停合成' : '开始合成'}
        </button>
        <label className="demo-meta">
          振幅 {amplitude}
          <input
            type="range"
            min={0}
            max={120}
            value={amplitude}
            onChange={(event) => setAmplitude(Number(event.target.value))}
          />
        </label>
        <button
          type="button"
          className="demo-btn"
          onClick={() => {
            setWave(null);
            setVol(0);
            setDuration(0);
            tickRef.current = 0;
          }}
        >
          重置
        </button>
      </div>

      <div className="demo-meta">
        <span>
          waveData.length <strong>{wave ? wave.length : 0}</strong>
        </span>
        <span>
          vol <strong>{vol}</strong>
        </span>
        <span>
          duration <strong>{(duration / 1000).toFixed(1)}s</strong>
        </span>
      </div>

      <WaveCanvas data={wave} />

      <div className="demo-hint">
        <code>waveData</code> 固定 1024 点，值域 0 ~ 255，<strong>128 是中线</strong>；把它除以 128
        再乘画布半高就是 y 坐标。<code>vol</code> 是 0 ~ 100 的整数（底层直接给的那种），画音量条别自己再算一遍。
        <code>duration</code> 单位是毫秒，暂停时不再推送，波形会自然冻结。
      </div>
    </Stage>
  );
}
