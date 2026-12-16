import { useEffect, useRef, useState, type ReactNode } from 'react';
import './demo.css';

declare const __DOC_BASE__: string;

export const BASE = typeof __DOC_BASE__ === 'string' ? __DOC_BASE__ : '/';

/** Rspress 走 SSG：麦克风 / AudioContext 只能在浏览器里用，所以挂载后才渲染。 */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

export function Stage({
  label,
  children,
  minHeight = 220,
}: {
  label: string;
  children: ReactNode;
  minHeight?: number;
}) {
  const mounted = useMounted();
  return (
    <div className="demo-stage">
      <div className="demo-label">{label}</div>
      {mounted ? children : <div style={{ minHeight }} />}
    </div>
  );
}

export function ValuePanel({ title, value }: { title: string; value: unknown }) {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  return (
    <div className="demo-value">
      <div className="demo-value__title">{title}</div>
      <pre>{text}</pre>
    </div>
  );
}

/** 时域波形：waveData 是 1024 个 0~255 的点，128 为中线。 */
export function WaveCanvas({
  data,
  height = 120,
}: {
  data: Uint8Array | null;
  height?: number;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height: h } = canvas;
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(0, 0, width, h);

    ctx.strokeStyle = '#1f2a3a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(width, h / 2);
    ctx.stroke();

    if (!data || data.length === 0) return;

    ctx.strokeStyle = '#00e676';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const slice = width / data.length;
    for (let i = 0; i < data.length; i += 1) {
      const y = (data[i] / 128) * (h / 2);
      if (i === 0) ctx.moveTo(0, y);
      else ctx.lineTo(i * slice, y);
    }
    ctx.stroke();
  }, [data]);

  return <canvas className="demo-wave" ref={ref} width={600} height={height} />;
}
