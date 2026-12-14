import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Loader2, Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import type { GeneratedVideoSpec, VideoSceneFrame } from '../utils/olymgateAiConfig';

interface MotionVideoPlayerProps {
  spec: GeneratedVideoSpec;
  accentHex: string;
  onSpeakNarration?: (text: string) => void;
}

function drawSceneFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: VideoSceneFrame,
  sceneProgress: number,
  globalTime: number
) {
  // Base atmospheric gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, scene.primaryColor);
  grad.addColorStop(0.55, scene.secondaryColor);
  grad.addColorStop(1, '#080c1f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Motion-specific kinetic visual layer
  ctx.save();
  const cx = width * 0.5;
  const cy = height * 0.46;

  if (scene.motionStyle === 'orbit') {
    for (let i = 0; i < 6; i++) {
      const angle = globalTime * (0.45 + i * 0.08) + i * 1.05;
      const rx = 110 + i * 38;
      const ry = 46 + i * 16;
      ctx.strokeStyle = i % 2 === 0 ? `${scene.accentColor}66` : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0.22, 0, Math.PI * 2);
      ctx.stroke();

      const ox = cx + Math.cos(angle) * rx;
      const oy = cy + Math.sin(angle) * ry;
      ctx.fillStyle = scene.accentColor;
      ctx.beginPath();
      ctx.arc(ox, oy, 4.5 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (scene.motionStyle === 'wave') {
    for (let layer = 0; layer < 4; layer++) {
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 18) {
        const y =
          height * (0.56 + layer * 0.08) +
          Math.sin(x * 0.012 + globalTime * (1.2 + layer * 0.3) + layer) * (24 - layer * 3);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = layer === 0 ? `${scene.accentColor}44` : `rgba(255,255,255,${0.08 - layer * 0.014})`;
      ctx.fill();
    }
  } else if (scene.motionStyle === 'rise') {
    for (let i = 0; i < 24; i++) {
      const px = ((i * 97) % width);
      const py = height - (((globalTime * (36 + (i % 5) * 14) + i * 43) % (height + 80)) - 40);
      const radius = 2.5 + (i % 4) * 2.2;
      ctx.fillStyle = i % 3 === 0 ? `${scene.accentColor}aa` : 'rgba(255,255,255,0.38)';
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // zoom radiant sun & clouds
    const scale = 1 + sceneProgress * 0.16;
    const radial = ctx.createRadialGradient(cx, cy, 12, cx, cy, 190 * scale);
    radial.addColorStop(0, '#fff4d4');
    radial.addColorStop(0.35, `${scene.accentColor}aa`);
    radial.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = radial;
    ctx.beginPath();
    ctx.arc(cx, cy, 200 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Subtle dark lower gradient for crisp cinema captions
  const fade = ctx.createLinearGradient(0, height * 0.52, 0, height);
  fade.addColorStop(0, 'rgba(6, 10, 24, 0)');
  fade.addColorStop(1, 'rgba(6, 10, 24, 0.86)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, height * 0.52, width, height * 0.48);

  // Accent bar + crisp title & subtitle
  const slideOffset = (1 - Math.min(sceneProgress * 4, 1)) * 14;
  ctx.fillStyle = scene.accentColor;
  ctx.fillRect(36, height - 118 + slideOffset, 48, 3);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 28px Outfit, system-ui, sans-serif';
  ctx.fillText(scene.title.slice(0, 46), 36, height - 76 + slideOffset);

  ctx.fillStyle = 'rgba(255,255,255,0.84)';
  ctx.font = '400 16px Outfit, system-ui, sans-serif';
  ctx.fillText(scene.subtitle.slice(0, 74), 36, height - 46 + slideOffset);
}

export const MotionVideoPlayer: React.FC<MotionVideoPlayerProps> = ({
  spec,
  accentHex,
  onSpeakNarration,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [exporting, setExporting] = useState(false);

  const totalDuration = useMemo(
    () => Math.max(1, spec.scenes.reduce((acc, s) => acc + (s.durationSec || 4), 0)),
    [spec.scenes]
  );

  const findSceneAtTime = (t: number) => {
    let cursor = 0;
    for (let i = 0; i < spec.scenes.length; i++) {
      const dur = spec.scenes[i].durationSec || 4;
      if (t <= cursor + dur || i === spec.scenes.length - 1) {
        return {
          index: i,
          scene: spec.scenes[i],
          localProgress: Math.min(1, Math.max(0, (t - cursor) / dur)),
        };
      }
      cursor += dur;
    }
    return { index: 0, scene: spec.scenes[0], localProgress: 0 };
  };

  // Render static/current frame whenever time or spec changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || spec.scenes.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { scene, localProgress } = findSceneAtTime(currentTime);
    drawSceneFrame(ctx, canvas.width, canvas.height, scene, localProgress, currentTime + 1.2);
  }, [currentTime, spec]);

  // Smooth playback loop when playing
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= totalDuration) {
          return 0;
        }
        return next;
      });
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing, totalDuration]);

  const handleDownloadWebm = async () => {
    const canvas = canvasRef.current;
    if (!canvas || exporting || typeof MediaRecorder === 'undefined') return;
    setExporting(true);
    setPlaying(false);

    try {
      const stream = canvas.captureStream(24);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      });

      recorder.start();
      const ctx = canvas.getContext('2d');
      const recordDuration = Math.min(totalDuration, 8);
      const fps = 24;
      const totalFrames = Math.floor(recordDuration * fps);

      for (let f = 0; f < totalFrames; f++) {
        const t = (f / totalFrames) * totalDuration;
        if (ctx) {
          const { scene, localProgress } = findSceneAtTime(t);
          drawSceneFrame(ctx, canvas.width, canvas.height, scene, localProgress, t + 1.2);
        }
        await new Promise((r) => window.setTimeout(r, 1000 / fps));
      }

      recorder.stop();
      const blob = await donePromise;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${spec.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'olymgate-video'}.webm`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally {
      setExporting(false);
    }
  };

  const activeInfo = findSceneAtTime(currentTime);
  const pct = Math.min(100, (currentTime / totalDuration) * 100);

  return (
    <div className="space-y-2.5">
      <div className="relative overflow-hidden rounded-xl border border-white/15 bg-[#090d1e]">
        <canvas
          ref={canvasRef}
          width={640}
          height={360}
          className="w-full aspect-video block"
        />
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded bg-black/60 text-[10px] font-mono uppercase tracking-wider text-white/90">
            Scene {activeInfo.index + 1}/{spec.scenes.length}
          </span>
        </div>
      </div>

      {/* Progress bar */}
      <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
        <div
          className="h-full transition-[width] duration-100"
          style={{ width: `${pct}%`, backgroundColor: accentHex }}
        />
      </div>

      {/* Player controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? 'Pause generated video' : 'Play generated video'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white font-semibold transition-opacity hover:opacity-90 cursor-pointer"
            style={{ backgroundColor: accentHex }}
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{playing ? 'Pause' : 'Play Video'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCurrentTime(0);
              setPlaying(true);
            }}
            aria-label="Restart generated video"
            className="p-1.5 rounded-lg border border-white/20 text-white/85 hover:text-white hover:border-white/45 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {onSpeakNarration && (
            <button
              type="button"
              onClick={() => onSpeakNarration(spec.narration)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/20 text-white/85 hover:text-white hover:border-white/45 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Voiceover</span>
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleDownloadWebm()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/20 text-white/90 hover:text-white hover:border-white/50 disabled:opacity-50 cursor-pointer"
        >
          {exporting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
          <span>{exporting ? 'Exporting...' : 'Download Video'}</span>
        </button>
      </div>
    </div>
  );
};
