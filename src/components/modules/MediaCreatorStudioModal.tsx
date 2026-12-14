import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  FlipHorizontal2,
  Loader2,
  Radio,
  RotateCw,
  Send,
  Sliders,
  Sparkles,
  Square,
  Type,
  Upload,
  Video,
  X,
} from 'lucide-react';

type StudioTarget = 'post' | 'story';
type CaptureMode = 'upload' | 'live';
type FilterPresetId = 'original' | 'cinematic' | 'neon_pub' | 'golden' | 'mono' | 'vivid_3d';
type OverlayPosition = 'top' | 'center' | 'bottom';

interface MediaCreatorStudioModalProps {
  open: boolean;
  initialTarget: StudioTarget;
  initialMode: CaptureMode;
  isAuthenticated: boolean;
  apiFetch: <T>(url: string, options?: RequestInit) => Promise<T>;
  onClose: () => void;
  onPublished: (message: string) => void;
}

const FILTER_PRESETS: Array<{ id: FilterPresetId; label: string; css: string }> = [
  { id: 'original', label: 'Original', css: '' },
  { id: 'cinematic', label: 'Cinematic', css: 'contrast(1.18) saturate(1.15) sepia(0.12)' },
  { id: 'neon_pub', label: 'Neon Pub', css: 'contrast(1.24) saturate(1.65) hue-rotate(-14deg)' },
  { id: 'golden', label: 'Golden Hour', css: 'brightness(1.06) saturate(1.35) sepia(0.28)' },
  { id: 'mono', label: 'Mono Noir', css: 'grayscale(1) contrast(1.28)' },
  { id: 'vivid_3d', label: 'Vivid 3D', css: 'contrast(1.22) saturate(1.48) brightness(1.04)' },
];

const MAX_UPLOAD_BYTES = 3_400_000;

export const MediaCreatorStudioModal: React.FC<MediaCreatorStudioModalProps> = ({
  open,
  initialTarget,
  initialMode,
  isAuthenticated,
  apiFetch,
  onClose,
  onPublished,
}) => {
  const [target, setTarget] = useState<StudioTarget>(initialTarget);
  const [mode, setMode] = useState<CaptureMode>(initialMode);
  const [postType, setPostType] = useState<'photo' | 'reel' | 'video' | 'project_demo'>('reel');
  const [category, setCategory] = useState('creative');
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [storyTag, setStoryTag] = useState('Live Update');
  const [hashtags, setHashtags] = useState('');

  // Loaded or recorded media state
  const [mediaDataUrl, setMediaDataUrl] = useState<string | null>(null);
  const [mediaKind, setMediaKind] = useState<'image' | 'video' | null>(null);
  const [mediaFileName, setMediaFileName] = useState<string>('');

  // Live Camera & MediaRecorder state
  const [cameraActive, setCameraActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  // Built-In Visual Editing Tool state
  const [filterPreset, setFilterPreset] = useState<FilterPresetId>('original');
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [flipHorizontal, setFlipHorizontal] = useState(false);
  const [overlayText, setOverlayText] = useState('');
  const [overlayPos, setOverlayPos] = useState<OverlayPosition>('bottom');

  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setRecording(false);
    setRecordSeconds(0);
  }, []);

  useEffect(() => {
    if (open) {
      setTarget(initialTarget);
      setMode(initialMode);
      setErrorMsg(null);
    } else {
      stopCamera();
    }
  }, [open, initialTarget, initialMode, stopCamera]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  if (!open) return null;

  const presetCss = FILTER_PRESETS.find((p) => p.id === filterPreset)?.css ?? '';
  const computedCssFilter = `${presetCss} brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`.trim();

  const startLiveCamera = async () => {
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Camera access is not available in this browser. Switch to Upload File to edit and post media.');
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 } },
        audio: true,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setMediaDataUrl(null);
      setMediaKind(null);
      window.setTimeout(() => {
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
        }
      }, 40);
    } catch {
      setErrorMsg('Camera or microphone permission was denied. Allow access or switch to Upload File.');
    }
  };

  const capturePhotoSnapshot = () => {
    const videoEl = liveVideoRef.current;
    if (!videoEl || !videoEl.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(1280, videoEl.videoWidth);
    canvas.height = Math.round((canvas.width / videoEl.videoWidth) * videoEl.videoHeight);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    setMediaDataUrl(dataUrl);
    setMediaKind('image');
    setMediaFileName(`live-snapshot-${Date.now()}.jpg`);
    setPostType('photo');
  };

  const toggleLiveRecording = () => {
    if (recording) {
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        recorderRef.current.stop();
      }
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setRecording(false);
      return;
    }

    if (!streamRef.current || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Start the live camera first before recording.');
      return;
    }

    setErrorMsg(null);
    chunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : 'video/mp4';

    try {
      const recorder = new MediaRecorder(streamRef.current, {
        mimeType,
        videoBitsPerSecond: 650_000,
      });
      recorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType.split(';')[0] });
        if (blob.size > MAX_UPLOAD_BYTES) {
          setErrorMsg('Recorded video exceeded 3.4 MB. Record a shorter clip (under ~18 seconds).');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          stopCamera();
          setMediaDataUrl(String(reader.result || ''));
          setMediaKind('video');
          setMediaFileName(`live-clip-${Date.now()}.webm`);
          setPostType('reel');
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => {
          if (s >= 20) {
            if (recorderRef.current?.state === 'recording') {
              recorderRef.current.stop();
            }
            return s;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setErrorMsg('Unable to start live video recording in this browser.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMsg('File exceeds 3.4 MB limit. Please pick a compressed photo or short video clip.');
      return;
    }
    const isImg = file.type.startsWith('image/');
    const isVid = file.type.startsWith('video/');
    if (!isImg && !isVid) {
      setErrorMsg('Please select an image (PNG, JPG, WebP, GIF) or video (MP4, WebM) file.');
      return;
    }
    stopCamera();
    const reader = new FileReader();
    reader.onload = () => {
      setMediaDataUrl(String(reader.result || ''));
      setMediaKind(isVid ? 'video' : 'image');
      setMediaFileName(file.name);
      setPostType(isVid ? 'reel' : 'photo');
    };
    reader.readAsDataURL(file);
  };

  const resetEdits = () => {
    setFilterPreset('original');
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setRotationDeg(0);
    setFlipHorizontal(false);
    setOverlayText('');
    setOverlayPos('bottom');
  };

  /** Bake filters, rotation, flip, and 3D glowing text overlay into a crisp JPEG data URL for images */
  const bakeEditedImage = async (src: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 1280;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const isRotated90 = rotationDeg % 180 !== 0;

        const canvas = document.createElement('canvas');
        canvas.width = isRotated90 ? h : w;
        canvas.height = isRotated90 ? w : h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }

        ctx.save();
        ctx.filter = computedCssFilter || 'none';
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((rotationDeg * Math.PI) / 180);
        ctx.scale(flipHorizontal ? -1 : 1, 1);
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
        ctx.restore();

        if (overlayText.trim()) {
          const text = overlayText.trim().slice(0, 80);
          const fontSize = Math.max(24, Math.round(canvas.width * 0.048));
          ctx.save();
          ctx.font = `700 ${fontSize}px Outfit, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const y =
            overlayPos === 'top'
              ? canvas.height * 0.14
              : overlayPos === 'center'
                ? canvas.height * 0.5
                : canvas.height * 0.86;
          ctx.shadowColor = 'rgba(139, 92, 246, 0.9)';
          ctx.shadowBlur = 18;
          ctx.lineWidth = Math.max(3, fontSize * 0.1);
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.strokeText(text, canvas.width / 2, y, canvas.width * 0.88);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(text, canvas.width / 2, y, canvas.width * 0.88);
          ctx.restore();
        }

        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.onerror = () => resolve(src);
      img.src = src;
    });
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setErrorMsg('Sign in with your OlymGate account to publish live videos, edited photos, or stories.');
      return;
    }
    if (caption.trim().length < 2 && !mediaDataUrl) {
      setErrorMsg('Add a caption or capture/upload media before publishing.');
      return;
    }

    setPublishing(true);
    setErrorMsg(null);
    try {
      let finalMedia = mediaDataUrl || undefined;
      if (finalMedia && mediaKind === 'image') {
        finalMedia = await bakeEditedImage(finalMedia);
      }

      if (target === 'story') {
        await apiFetch('/api/social/stories', {
          method: 'POST',
          body: JSON.stringify({
            caption: caption.trim() || overlayText.trim() || 'Shared a visual highlight',
            accentTag: storyTag.trim() || 'Live Story',
            mediaUrl: finalMedia,
          }),
        });
        onPublished('Published to glowing 24-hour Stories.');
      } else {
        const tagList = hashtags
          .split(/[,\s#]+/)
          .map((t) => t.trim())
          .filter(Boolean);
        await apiFetch('/api/social/posts', {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim() || overlayText.trim(),
            body: caption.trim() || overlayText.trim() || 'Shared from OlymGate Creator Studio',
            postType: mediaKind === 'video' ? postType : mediaKind === 'image' ? 'photo' : postType,
            category,
            mediaUrl: finalMedia,
            hashtags: tagList,
            visibility: 'public',
          }),
        });
        onPublished('Published to OlymGate Social feed.');
      }

      stopCamera();
      setMediaDataUrl(null);
      setMediaKind(null);
      setTitle('');
      setCaption('');
      setHashtags('');
      resetEdits();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to publish right now.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="OlymGate Live Creator and Editing Studio"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 overflow-y-auto"
    >
      <div className="w-full max-w-4xl rounded-3xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] shadow-2xl overflow-hidden my-auto">
        {/* Studio Header */}
        <div className="px-5 py-4 border-b border-[var(--og-border)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full og-story-ring-rainbow p-[2px] inline-flex items-center justify-center">
              <span className="w-full h-full rounded-full bg-[var(--og-bg)] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-[var(--og-accent)]" />
              </span>
            </span>
            <div>
              <h2 className="font-display og-text-3d text-base font-semibold text-[var(--og-text-strong)]">
                OlymGate Creator &amp; Visual Editing Studio
              </h2>
              <p className="text-[11px] text-[var(--og-muted)]">
                Go Live, capture camera clips, upload files, and edit with filters &amp; 3D overlays
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-full bg-[var(--og-bg)] border border-[var(--og-border)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTarget('post')}
                className={`px-3 py-1 rounded-full font-medium cursor-pointer transition-colors ${
                  target === 'post'
                    ? 'bg-[var(--og-accent)] text-white'
                    : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                }`}
              >
                Post / Reel
              </button>
              <button
                type="button"
                onClick={() => setTarget('story')}
                className={`px-3 py-1 rounded-full font-medium cursor-pointer transition-colors ${
                  target === 'story'
                    ? 'bg-[var(--og-accent)] text-white'
                    : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                }`}
              >
                24h Story Ring
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              aria-label="Close creator studio"
              className="p-1.5 rounded-full hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handlePublish} className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-5 max-h-[82vh] overflow-y-auto">
          {/* Left Stage: Live Camera / File Upload / Live Edited Preview */}
          <div className="lg:col-span-7 space-y-3">
            {/* Capture Mode Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode('live');
                  void startLiveCamera();
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                  mode === 'live'
                    ? 'bg-rose-600 text-white'
                    : 'bg-[var(--og-bg)] border border-[var(--og-border)] text-[var(--og-text)] hover:border-rose-500/60'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                <span>Go Live / Camera</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setMode('upload');
                  fileInputRef.current?.click();
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                  mode === 'upload'
                    ? 'bg-[var(--og-accent)] text-white'
                    : 'bg-[var(--og-bg)] border border-[var(--og-border)] text-[var(--og-text)] hover:border-[var(--og-accent)]'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Photo / Video</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm"
                onChange={handleFileChange}
                className="hidden"
              />

              {mediaFileName && (
                <span className="text-[11px] text-[var(--og-muted)] truncate ml-auto max-w-[180px]">
                  {mediaFileName}
                </span>
              )}
            </div>

            {/* Visual Preview Stage */}
            <div className="relative rounded-2xl bg-[#090b10] border border-[var(--og-border-strong)] aspect-video overflow-hidden flex items-center justify-center">
              {cameraActive ? (
                <>
                  <video
                    ref={liveVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                    style={{
                      filter: computedCssFilter,
                      transform: `scaleX(${flipHorizontal ? -1 : 1})`,
                    }}
                  />
                  {recording && (
                    <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-600 text-white text-[11px] font-semibold">
                      <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                      REC 00:{String(recordSeconds).padStart(2, '0')}
                    </span>
                  )}
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={capturePhotoSnapshot}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/95 text-slate-950 text-xs font-semibold cursor-pointer hover:bg-white"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Snapshot</span>
                    </button>
                    <button
                      type="button"
                      onClick={toggleLiveRecording}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white cursor-pointer ${
                        recording ? 'bg-rose-600 hover:bg-rose-500' : 'bg-[var(--og-accent)] hover:brightness-110'
                      }`}
                    >
                      {recording ? <Square className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
                      <span>{recording ? 'Stop Clip' : 'Record Live Video'}</span>
                    </button>
                  </div>
                </>
              ) : mediaDataUrl ? (
                <>
                  {mediaKind === 'video' ? (
                    <video
                      src={mediaDataUrl}
                      controls
                      className="w-full h-full object-contain"
                      style={{
                        filter: computedCssFilter,
                        transform: `rotate(${rotationDeg}deg) scaleX(${flipHorizontal ? -1 : 1})`,
                      }}
                    />
                  ) : (
                    <img
                      src={mediaDataUrl}
                      alt="Edited media preview"
                      className="w-full h-full object-contain transition-transform duration-200"
                      style={{
                        filter: computedCssFilter,
                        transform: `rotate(${rotationDeg}deg) scaleX(${flipHorizontal ? -1 : 1})`,
                      }}
                    />
                  )}
                  {overlayText.trim() && (
                    <div
                      className={`pointer-events-none absolute left-4 right-4 text-center px-3 py-1 font-display font-bold text-lg sm:text-2xl text-white og-text-3d ${
                        overlayPos === 'top'
                          ? 'top-4'
                          : overlayPos === 'center'
                            ? 'top-1/2 -translate-y-1/2'
                            : 'bottom-5'
                      }`}
                    >
                      {overlayText}
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center p-6 space-y-3">
                  <div className="w-16 h-16 mx-auto rounded-full og-story-ring-rainbow p-[2.5px]">
                    <div className="w-full h-full rounded-full bg-[#0d1018] flex items-center justify-center">
                      <Camera className="w-7 h-7 text-sky-400" />
                    </div>
                  </div>
                  <p className="text-sm font-medium text-white">
                    Start Live Camera or Upload a Photo / Video
                  </p>
                  <p className="text-xs text-slate-400 max-w-xs mx-auto">
                    Apply live studio filters, brightness/contrast tuning, rotation, and 3D text overlays before posting.
                  </p>
                </div>
              )}
            </div>

            {/* Built-In Visual Editing Toolbar */}
            <div className="rounded-2xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--og-text-strong)] inline-flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                  <span>Built-In Visual Editing Tool</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRotationDeg((d) => (d + 90) % 360)}
                    title="Rotate 90 degrees"
                    className="px-2 py-1 rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)] text-[11px] text-[var(--og-text)] hover:border-[var(--og-accent)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>Rotate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlipHorizontal((f) => !f)}
                    title="Flip horizontal"
                    className="px-2 py-1 rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)] text-[11px] text-[var(--og-text)] hover:border-[var(--og-accent)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FlipHorizontal2 className="w-3 h-3" />
                    <span>Flip</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetEdits}
                    className="px-2 py-1 rounded-lg text-[11px] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>

              {/* Filter Presets */}
              <div className="flex flex-wrap gap-1.5">
                {FILTER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setFilterPreset(preset.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                      filterPreset === preset.id
                        ? 'bg-[var(--og-accent)] text-white'
                        : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-text)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Brightness / Contrast / Saturation Sliders */}
              <div className="grid grid-cols-3 gap-2.5 text-[11px]">
                <label className="space-y-1">
                  <span className="flex justify-between text-[var(--og-muted)]">
                    <span>Brightness</span>
                    <span className="font-mono">{brightness}%</span>
                  </span>
                  <input
                    type="range"
                    min={50}
                    max={160}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full accent-[var(--og-accent)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between text-[var(--og-muted)]">
                    <span>Contrast</span>
                    <span className="font-mono">{contrast}%</span>
                  </span>
                  <input
                    type="range"
                    min={60}
                    max={170}
                    value={contrast}
                    onChange={(e) => setContrast(Number(e.target.value))}
                    className="w-full accent-[var(--og-accent)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between text-[var(--og-muted)]">
                    <span>Saturation</span>
                    <span className="font-mono">{saturation}%</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    value={saturation}
                    onChange={(e) => setSaturation(Number(e.target.value))}
                    className="w-full accent-[var(--og-accent)]"
                  />
                </label>
              </div>

              {/* 3D Overlay Text Control */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <div className="flex-1 min-w-[160px] flex items-center gap-1.5 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)] px-2.5 py-1.5">
                  <Type className="w-3.5 h-3.5 text-[var(--og-accent)] shrink-0" />
                  <input
                    type="text"
                    value={overlayText}
                    onChange={(e) => setOverlayText(e.target.value)}
                    placeholder="Add glowing 3D text overlay..."
                    aria-label="Glowing 3D text overlay"
                    className="w-full bg-transparent text-xs text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none"
                  />
                </div>
                <select
                  value={overlayPos}
                  onChange={(e) => setOverlayPos(e.target.value as OverlayPosition)}
                  aria-label="Overlay text position"
                  className="px-2.5 py-1.5 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)]"
                >
                  <option value="top">Top</option>
                  <option value="center">Center</option>
                  <option value="bottom">Bottom</option>
                </select>
              </div>
            </div>
          </div>

          {/* Right Column: Post / Story Metadata & Publish */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              {target === 'post' ? (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="space-y-1 text-xs">
                      <span className="meta-label block">Format</span>
                      <select
                        value={postType}
                        onChange={(e) => setPostType(e.target.value as typeof postType)}
                        className="galaxy-input py-2 text-xs"
                      >
                        <option value="reel">Reel / Short Video</option>
                        <option value="photo">Edited Photo</option>
                        <option value="video">Video Explainer</option>
                        <option value="project_demo">Project Demo</option>
                      </select>
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="meta-label block">Category</span>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="galaxy-input py-2 text-xs"
                      >
                        {['creative', 'education', 'engineering', 'ai', 'startup', 'science'].map((c) => (
                          <option key={c} value={c}>
                            {c.charAt(0).toUpperCase() + c.slice(1)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="meta-label block">Headline</span>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Give your video or photo a bold title..."
                      className="galaxy-input text-xs"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="meta-label block">Caption &amp; Story</span>
                    <textarea
                      rows={4}
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      placeholder="Describe what you built, discovered, or recorded..."
                      className="galaxy-input text-xs resize-none"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="meta-label block">Hashtags</span>
                    <input
                      type="text"
                      value={hashtags}
                      onChange={(e) => setHashtags(e.target.value)}
                      placeholder="#olymgate #live #robotics #ai"
                      className="galaxy-input text-xs"
                    />
                  </label>
                </>
              ) : (
                <>
                  <label className="block space-y-1">
                    <span className="meta-label block">Story Ring Tag</span>
                    <input
                      type="text"
                      value={storyTag}
                      onChange={(e) => setStoryTag(e.target.value)}
                      placeholder="e.g. Live Win, Lab Demo, Launch"
                      className="galaxy-input text-xs"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="meta-label block">Story Caption (24h Ring)</span>
                    <textarea
                      rows={5}
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      placeholder="Write a quick update to light up your circular story ring..."
                      className="galaxy-input text-xs resize-none"
                    />
                  </label>
                </>
              )}

              {errorMsg && (
                <div role="alert" className="rounded-xl px-3 py-2 text-xs bg-rose-500/15 border border-rose-500/35 text-rose-300">
                  {errorMsg}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[var(--og-border)] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onClose();
                }}
                className="galaxy-btn text-xs py-2 px-4"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={publishing}
                className="galaxy-btn-primary text-xs py-2 px-5"
              >
                {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>{target === 'story' ? 'Publish Story Ring' : 'Publish to Home'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
