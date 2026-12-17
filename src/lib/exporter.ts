import { applyPalette, GIFEncoder, quantize } from 'gifenc';
import { scheduleExportAudio, scheduleExportPlaylistAudio } from './audio';
import { getTotalDuration, renderSlideshowFrame } from './renderer';
import {
  getDimensions,
  type AudioPlaylistConfig,
  type AudioSourceMode,
  type AudioTrackState,
  type ExportResolution,
  type ExportResult,
  type RenderConfig,
  type SlideItem,
} from './types';

function pickSupportedVideoMime(includeAudio: boolean): { mimeType: string; ext: string } {
  const candidates = includeAudio
    ? [
        { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
        { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
        { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
        { mimeType: 'video/webm', ext: 'webm' },
        { mimeType: 'video/mp4', ext: 'mp4' },
      ]
    : [
        { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
        { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
        { mimeType: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
        { mimeType: 'video/webm', ext: 'webm' },
        { mimeType: 'video/mp4', ext: 'mp4' },
      ];

  for (const item of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(item.mimeType)) {
      return item;
    }
  }
  return { mimeType: '', ext: 'webm' };
}

export async function exportSlideshowVideo(options: {
  slides: SlideItem[];
  config: RenderConfig;
  audioMode: AudioSourceMode;
  audioTrack: AudioTrackState | null;
  audioPlaylist: AudioPlaylistConfig;
  resolution: ExportResolution;
  fps: number;
  onProgress: (pct: number, status: string) => void;
  signal: AbortSignal;
}): Promise<ExportResult> {
  const { slides, config, audioMode, audioTrack, audioPlaylist, resolution, fps, onProgress, signal } = options;
  const validSlides = slides.filter((s) => s.img && s.loaded && !s.error);
  if (validSlides.length === 0) {
    throw new Error('Sube al menos una imagen para exportar el video.');
  }

  const { width, height } = getDimensions(config.aspectRatio, resolution, false);
  const totalDuration = getTotalDuration(validSlides.length, config.slideDuration);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo de renderizado.');
  }

  // Render frame 0 before starting capture
  renderSlideshowFrame(ctx, width, height, validSlides, 0, config);

  const videoStream = canvas.captureStream(fps);
  const usePlaylist: boolean =
    audioMode === 'playlist' &&
    audioPlaylist.tracks.length > 0 &&
    !audioPlaylist.muted &&
    audioPlaylist.volume > 0;
  const useSingle: boolean =
    audioMode === 'single' &&
    Boolean( audioTrack && !audioTrack.muted && audioTrack.volume > 0 );
  const includeAudio: boolean = usePlaylist || useSingle;
  let audioCtx: AudioContext | null = null;
  let stopAudio: (() => void) | null = null;

  const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

  if ( includeAudio ) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }
    const scheduled = usePlaylist
      ? scheduleExportPlaylistAudio( audioCtx, audioPlaylist, totalDuration )
      : scheduleExportAudio( audioCtx, audioTrack!, totalDuration );
    stopAudio = scheduled.stop;
    combinedTracks.push(...scheduled.stream.getAudioTracks());
  }

  const combinedStream = new MediaStream(combinedTracks);
  const { mimeType, ext } = pickSupportedVideoMime(includeAudio);

  const bitrateMap: Record<ExportResolution, number> = {
    '1080p': 8_000_000,
    '720p': 5_000_000,
    '480p': 2_500_000,
  };

  const recorder = new MediaRecorder(
    combinedStream,
    mimeType
      ? { mimeType, videoBitsPerSecond: bitrateMap[resolution] }
      : { videoBitsPerSecond: bitrateMap[resolution] }
  );

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  return new Promise<ExportResult>((resolve, reject) => {
    let rafId = 0;
    let finished = false;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (stopAudio) stopAudio();
      if (audioCtx && audioCtx.state !== 'closed') {
        void audioCtx.close();
      }
      combinedStream.getTracks().forEach((t) => t.stop());
    };

    const handleAbort = () => {
      if (finished) return;
      finished = true;
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      cleanup();
      reject(new DOMException('Exportación cancelada', 'AbortError'));
    };

    signal.addEventListener('abort', handleAbort, { once: true });

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error('Error durante la codificación de video.'));
    };

    recorder.onstop = () => {
      if (finished) return;
      finished = true;
      signal.removeEventListener('abort', handleAbort);
      cleanup();

      const finalMime = mimeType || 'video/webm';
      const blob = new Blob(chunks, { type: finalMime });
      const url = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
      resolve({
        blob,
        url,
        filename: `cadencia-slides-${stamp}.${ext}`,
        format: 'video',
        mimeType: finalMime,
        sizeBytes: blob.size,
        durationSec: totalDuration,
      });
    };

    recorder.start(100);
    const startTime = performance.now();
    onProgress(1, includeAudio ? 'Grabando video y mezclando audio...' : 'Grabando video...');

    const step = (now: number) => {
      if (finished) return;
      const elapsedSec = (now - startTime) / 1000;

      if (elapsedSec >= totalDuration) {
        renderSlideshowFrame(ctx, width, height, validSlides, totalDuration - 0.001, config);
        onProgress(99, 'Finalizando contenedor de video...');
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        return;
      }

      renderSlideshowFrame(ctx, width, height, validSlides, elapsedSec, config);
      const pct = Math.min(98, Math.round((elapsedSec / totalDuration) * 98));
      onProgress(
        pct,
        includeAudio
          ? `Renderizando video + audio (${elapsedSec.toFixed(1)}s / ${totalDuration.toFixed(1)}s)`
          : `Renderizando video (${elapsedSec.toFixed(1)}s / ${totalDuration.toFixed(1)}s)`
      );
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
  });
}

export async function exportSlideshowGif(options: {
  slides: SlideItem[];
  config: RenderConfig;
  resolution: ExportResolution;
  fps: number;
  onProgress: (pct: number, status: string) => void;
  signal: AbortSignal;
}): Promise<ExportResult> {
  const { slides, config, resolution, fps, onProgress, signal } = options;
  const validSlides = slides.filter((s) => s.img && s.loaded && !s.error);
  if (validSlides.length === 0) {
    throw new Error('Sube al menos una imagen para exportar el GIF.');
  }

  const { width, height } = getDimensions(config.aspectRatio, resolution, true);
  const totalDuration = getTotalDuration(validSlides.length, config.slideDuration);
  const safeFps = Math.min(20, Math.max(8, fps));
  const totalFrames = Math.max(2, Math.round(totalDuration * safeFps));
  const delayMs = Math.round(1000 / safeFps);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo para GIF.');
  }

  const gif = GIFEncoder();

  for (let i = 0; i < totalFrames; i++) {
    if (signal.aborted) {
      throw new DOMException('Exportación cancelada', 'AbortError');
    }

    const timeSec = (i / totalFrames) * totalDuration;
    renderSlideshowFrame(ctx, width, height, validSlides, timeSec, config);

    const imageData = ctx.getImageData(0, 0, width, height);
    const palette = quantize(imageData.data, 256, { format: 'rgb565' });
    const indexed = applyPalette(imageData.data, palette, 'rgb565');

    gif.writeFrame(indexed, width, height, {
      palette,
      delay: delayMs,
      repeat: config.loopSlideshow ? 0 : -1,
    });

    const pct = Math.min(98, Math.round(((i + 1) / totalFrames) * 98));
    onProgress(pct, `Codificando fotograma ${i + 1} de ${totalFrames}...`);

    // Yield to browser so UI progress bar and cancel button stay fluid
    if (i % 2 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  gif.finish();
  onProgress(100, 'GIF completado');

  const bytes = gif.bytes();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'image/gif' });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');

  return {
    blob,
    url,
    filename: `cadencia-slides-${stamp}.gif`,
    format: 'gif',
    mimeType: 'image/gif',
    sizeBytes: blob.size,
    durationSec: totalDuration,
  };
}
