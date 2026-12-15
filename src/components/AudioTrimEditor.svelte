<script lang="ts">
  import { fade } from 'svelte/transition';
  import Icon from './Icon.svelte';
  import { formatTime, type AudioTrackState } from '../lib/types';
  import { MUSIC_LIBRARY } from '../musics';

  let {
    audioTrack,
    totalVideoDuration,
    isCoveringAudio,
    currentTime,
    isPlaying,
    isAuditioningAudio,
    isDark,
    isLoadingAudio,
    audioError,
    onUploadAudio,
    onLoadSampleAudio,
    onUpdateAudio,
    onMatchExactDuration,
    onToggleAudition,
    onRemoveAudio,
  }: {
    audioTrack: AudioTrackState | null;
    totalVideoDuration: number;
    isCoveringAudio: boolean;
    currentTime: number;
    isPlaying: boolean;
    isAuditioningAudio: boolean;
    isDark: boolean;
    isLoadingAudio: boolean;
    audioError: string | null;
    onUploadAudio: (file: File) => void;
    onLoadSampleAudio: (trackId: string) => void;
    onUpdateAudio: (patch: Partial<AudioTrackState>) => void;
    onMatchExactDuration: () => void;
    onToggleAudition: () => void;
    onRemoveAudio: () => void;
  } = $props();

  let audioInputEl: HTMLInputElement | undefined = $state();
  let waveCanvasEl: HTMLCanvasElement | undefined = $state();
  let waveContainerEl: HTMLDivElement | undefined = $state();
  let waveWidth = $state(600);
  let isDragOverAudio = $state(false);
  let dragMode = $state<'start' | 'end' | 'window' | null>(null);
  let dragOriginX = $state(0);
  let dragOriginStart = $state(0);
  let dragOriginEnd = $state(0);

  const selectedClipDuration = $derived(
    audioTrack ? Math.max(0.1, audioTrack.trimEnd - audioTrack.trimStart) : 0
  );

  const isExactMatch = $derived(
    audioTrack !== null &&
      totalVideoDuration > 0 &&
      Math.abs(selectedClipDuration - totalVideoDuration) < 0.08
  );

  const startPct = $derived(
    audioTrack && audioTrack.duration > 0 ? (audioTrack.trimStart / audioTrack.duration) * 100 : 0
  );
  const endPct = $derived(
    audioTrack && audioTrack.duration > 0 ? (audioTrack.trimEnd / audioTrack.duration) * 100 : 100
  );

  // Current playhead mapped onto the audio track timeline
  const audioPlayheadPct = $derived.by(() => {
    if (!audioTrack || audioTrack.duration <= 0) return null;
    const clipLen = Math.max(0.1, audioTrack.trimEnd - audioTrack.trimStart);
    if (!audioTrack.loop && currentTime > clipLen) return null;
    const offset = audioTrack.loop
      ? ((currentTime % clipLen) + clipLen) % clipLen
      : Math.min(clipLen, Math.max(0, currentTime));
    const trackTime = audioTrack.trimStart + offset;
    return (trackTime / audioTrack.duration) * 100;
  });

  // Observe waveform container resize so canvas stays sharp on viewport changes
  $effect(() => {
    const el = waveContainerEl;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && Math.abs(w - waveWidth) > 2) {
        waveWidth = Math.floor(w);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  });

  // Render crisp theme-aware waveform on canvas
  $effect(() => {
    const track = audioTrack;
    const dark = isDark;
    const _start = track?.trimStart ?? 0;
    const _end = track?.trimEnd ?? 0;
    const _w = waveWidth;
    const canvas = waveCanvasEl;
    if (!track || !canvas) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(240, Math.floor(rect.width || _w));
    const cssH = Math.max(68, Math.floor(rect.height));

    if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
      canvas.width = cssW * dpr;
      canvas.height = cssH * dpr;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const peaks = track.peaks;
    const count = peaks.length;
    const gap = 2;
    const barW = Math.max(1.5, (cssW - gap * (count - 1)) / count);
    const startRatio = _start / track.duration;
    const endRatio = _end / track.duration;
    const midY = cssH / 2;

    const activeGradient: CanvasGradient = ctx.createLinearGradient( 0, 0, cssW, 0 );
    if ( dark ) {
      activeGradient.addColorStop( 0, '#818CF8' );
      activeGradient.addColorStop( 0.5, '#A78BFA' );
      activeGradient.addColorStop( 1, '#22D3EE' );
    } else {
      activeGradient.addColorStop( 0, '#4F46E5' );
      activeGradient.addColorStop( 0.5, '#7C3AED' );
      activeGradient.addColorStop( 1, '#06B6D4' );
    }
    const inactiveColor: string = dark ? 'rgba(148, 163, 184, 0.28)' : 'rgba(100, 116, 139, 0.32)';

    for ( let i = 0; i < count; i++ ) {
      const ratio = i / count;
      const inWindow = ratio >= startRatio && ratio <= endRatio;
      const barH = Math.max( 4, peaks[ i ] * ( cssH - 12 ) );
      const x = i * ( barW + gap );
      const y = midY - barH / 2;

      ctx.fillStyle = inWindow ? activeGradient : inactiveColor;
      ctx.beginPath();
      ctx.roundRect( x, y, barW, barH, 2 );
      ctx.fill();
    }

    ctx.restore();
  });

  function handleFileChange(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    if (input.files && input.files[0]) {
      onUploadAudio(input.files[0]);
      input.value = '';
    }
  }

  function startDrag(mode: 'start' | 'end' | 'window', e: PointerEvent) {
    if (!audioTrack || !waveContainerEl) return;
    e.stopPropagation();
    dragMode = mode;
    dragOriginX = e.clientX;
    dragOriginStart = audioTrack.trimStart;
    dragOriginEnd = audioTrack.trimEnd;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: PointerEvent) {
    if (!dragMode || !audioTrack || !waveContainerEl) return;
    const rect = waveContainerEl.getBoundingClientRect();
    const deltaRatio = (e.clientX - dragOriginX) / rect.width;
    const deltaSec = deltaRatio * audioTrack.duration;
    const minLen = 0.5;

    if (dragMode === 'window') {
      const span = dragOriginEnd - dragOriginStart;
      let nextStart = dragOriginStart + deltaSec;
      nextStart = Math.max(0, Math.min(audioTrack.duration - span, nextStart));
      onUpdateAudio({
        trimStart: Number(nextStart.toFixed(2)),
        trimEnd: Number((nextStart + span).toFixed(2)),
      });
    } else if (dragMode === 'start') {
      if (audioTrack.lockToDuration && totalVideoDuration > 0) {
        const span = Math.min(audioTrack.duration, totalVideoDuration);
        const nextStart = Math.max(0, Math.min(audioTrack.duration - span, dragOriginStart + deltaSec));
        onUpdateAudio({
          trimStart: Number(nextStart.toFixed(2)),
          trimEnd: Number((nextStart + span).toFixed(2)),
        });
      } else {
        const nextStart = Math.max(0, Math.min(dragOriginEnd - minLen, dragOriginStart + deltaSec));
        onUpdateAudio({ trimStart: Number(nextStart.toFixed(2)) });
      }
    } else if (dragMode === 'end') {
      if (audioTrack.lockToDuration && totalVideoDuration > 0) {
        const span = Math.min(audioTrack.duration, totalVideoDuration);
        const nextEnd = Math.min(audioTrack.duration, Math.max(span, dragOriginEnd + deltaSec));
        onUpdateAudio({
          trimStart: Number((nextEnd - span).toFixed(2)),
          trimEnd: Number(nextEnd.toFixed(2)),
        });
      } else {
        const nextEnd = Math.min(audioTrack.duration, Math.max(dragOriginStart + minLen, dragOriginEnd + deltaSec));
        onUpdateAudio({ trimEnd: Number(nextEnd.toFixed(2)) });
      }
    }
  }

  function handlePointerUp(e: PointerEvent) {
    if (!dragMode) return;
    dragMode = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  }
  function handleAudioDragOver(e: DragEvent) {
    if (e.dataTransfer?.types.includes('Files')) {
      e.preventDefault();
      isDragOverAudio = true;
    }
  }

  function handleAudioDragLeave(e: DragEvent) {
    if (e.currentTarget === e.target) {
      isDragOverAudio = false;
    }
  }

  function handleAudioDrop(e: DragEvent) {
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('audio/')) {
      e.preventDefault();
      isDragOverAudio = false;
      onUploadAudio(file);
    } else {
      isDragOverAudio = false;
    }
  }

  function handleHandleKeydown(edge: 'start' | 'end', e: KeyboardEvent) {
    if (!audioTrack) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const step = (e.shiftKey ? 1.0 : 0.1) * (e.key === 'ArrowRight' ? 1 : -1);
    const minLen = 0.5;
    if (edge === 'start') {
      if (audioTrack.lockToDuration && totalVideoDuration > 0) {
        const span = Math.min(audioTrack.duration, totalVideoDuration);
        const nextStart = Math.max(0, Math.min(audioTrack.duration - span, audioTrack.trimStart + step));
        onUpdateAudio({
          trimStart: Number(nextStart.toFixed(2)),
          trimEnd: Number((nextStart + span).toFixed(2)),
        });
      } else {
        const nextStart = Math.max(0, Math.min(audioTrack.trimEnd - minLen, audioTrack.trimStart + step));
        onUpdateAudio({ trimStart: Number(nextStart.toFixed(2)) });
      }
    } else {
      if (audioTrack.lockToDuration && totalVideoDuration > 0) {
        const span = Math.min(audioTrack.duration, totalVideoDuration);
        const nextEnd = Math.min(audioTrack.duration, Math.max(span, audioTrack.trimEnd + step));
        onUpdateAudio({
          trimStart: Number((nextEnd - span).toFixed(2)),
          trimEnd: Number(nextEnd.toFixed(2)),
        });
      } else {
        const nextEnd = Math.min(audioTrack.duration, Math.max(audioTrack.trimStart + minLen, audioTrack.trimEnd + step));
        onUpdateAudio({ trimEnd: Number(nextEnd.toFixed(2)) });
      }
    }
  }
</script>

<section
  class="aurora-panel rounded-2xl p-4 sm:p-5 transition-all duration-200 {isDragOverAudio
    ? 'border-indigo-500! ring-2 ring-indigo-500/25'
    : ''}"
  ondragover={handleAudioDragOver}
  ondragleave={handleAudioDragLeave}
  ondrop={handleAudioDrop}
  aria-label="Editor de música y recorte de audio"
>
  <input
    bind:this={audioInputEl}
    type="file"
    accept="audio/*"
    class="hidden"
    onchange={handleFileChange}
  />

  <div class="flex flex-wrap items-center justify-between gap-3 mb-3.5">
    <div class="flex flex-wrap items-baseline gap-2.5">
      <h2 class="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
        Pista musical y recorte
      </h2>
      {#if audioTrack}
        <span class="text-xs text-slate-500 dark:text-slate-400 truncate max-w-65">
          {audioTrack.fileName}
        </span>
        <span class="text-slate-300 dark:text-slate-700 text-xs" aria-hidden="true">·</span>
        <span class="text-xs font-mono tabular-nums text-indigo-600 dark:text-cyan-300 font-medium">
          Recorte {formatTime(selectedClipDuration)}
        </span>
      {:else}
        <span class="text-xs text-slate-500 dark:text-slate-400">
          Sin música de fondo
        </span>
      {/if}
    </div>

    {#if audioTrack}
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onclick={onMatchExactDuration}
          disabled={totalVideoDuration <= 0}
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap {isExactMatch
            ? 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/25'
            : 'bg-indigo-500/14 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/22 ring-1 ring-indigo-500/25'}"
        >
          <Icon name={isExactMatch ? 'check' : 'scissors'} size={13} />
          <span>
            {isExactMatch
              ? `Sincronizado (${formatTime(totalVideoDuration)})`
              : `Recortar al video (${formatTime(totalVideoDuration)})`}
          </span>
        </button>

        <button
          type="button"
          onclick={() => onUpdateAudio({ lockToDuration: !audioTrack.lockToDuration })}
          aria-pressed={audioTrack.lockToDuration}
          title="Mantener el ancho de recorte igual a la duración del video al arrastrar"
          class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap {audioTrack.lockToDuration
            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-sm'
            : 'text-slate-600 dark:text-slate-300 hover:bg-indigo-500/10'}"
        >
          <Icon name={audioTrack.lockToDuration ? 'lock' : 'unlock'} size={13} />
          <span class="hidden sm:inline">Fijar tamaño</span>
        </button>

        <button
          type="button"
          onclick={() => audioInputEl?.click()}
          class="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-indigo-500/10 transition-colors cursor-pointer whitespace-nowrap"
        >
          Cambiar
        </button>

        <button
          type="button"
          onclick={onRemoveAudio}
          aria-label="Quitar canción"
          class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
        >
          <Icon name="trash" size={14} />
        </button>
      </div>
    {/if}
  </div>

  {#if audioError}
    <p class="mb-3 text-xs text-rose-600 dark:text-rose-400" transition:fade={{ duration: 150 }}>
      {audioError}
    </p>
  {/if}

  {#if !audioTrack}
    <!-- Clean Empty Audio Drop Area -->
    <div
      class="space-y-3.5 rounded-xl border border-dashed border-indigo-300/65 dark:border-slate-700/80 bg-white/40 dark:bg-slate-900/30 backdrop-blur-sm px-4 py-4"
      in:fade={{ duration: 150 }}
    >
      <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div class="flex items-center gap-3.5">
          <div
            class="w-10 h-10 rounded-xl bg-indigo-500/12 dark:bg-indigo-500/18 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-300 shrink-0"
          >
            <Icon name="music" size={18} />
          </div>
          <div>
            <p class="text-sm font-medium text-slate-900 dark:text-slate-100">
              Añade una canción de fondo para tu secuencia
            </p>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              MP3, WAV, OGG o M4A · Recorta el fragmento exacto, activa bucle y regula el volumen.
            </p>
          </div>
        </div>

        <button
          type="button"
          onclick={() => audioInputEl?.click()}
          disabled={isLoadingAudio}
          class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white hover:bg-indigo-950 dark:hover:bg-indigo-50 text-white dark:text-slate-950 text-xs font-semibold shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <Icon name="upload" size={14} />
          Subir canción
        </button>
      </div>

      <!-- Built-in Music Library Picker (Real Audio Files + Generated .ts Tracks) -->
      <div class="flex flex-wrap items-center gap-2 pt-2.5 border-t border-indigo-500/10 dark:border-white/6">
        <span class="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
          {isLoadingAudio ? 'Cargando pista...' : 'Biblioteca de música:'}
        </span>
        {#each MUSIC_LIBRARY as track (track.id)}
          <button
            type="button"
            onclick={() => onLoadSampleAudio(track.id)}
            disabled={isLoadingAudio}
            title={track.shortDesc}
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-500/20 dark:border-white/10 bg-white/65 dark:bg-slate-900/50 hover:border-indigo-400/70 hover:bg-indigo-500/10 text-xs font-medium text-slate-700 dark:text-slate-200 transition-all cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Icon name="music" size={12} class="text-indigo-500 dark:text-cyan-300" />
            <span>{track.label}</span>
          </button>
        {/each}
      </div>
    </div>
  {:else}
    <!-- Interactive Waveform Trim Editor -->
    <div class="space-y-3.5" in:fade={{ duration: 180 }}>
      <div
        bind:this={waveContainerEl}
        class="relative h-21.5 rounded-xl bg-slate-100/75 dark:bg-[#080C19]/80 backdrop-blur-sm border border-indigo-500/15 dark:border-white/8 overflow-hidden select-none touch-none"
      >
        <canvas bind:this={waveCanvasEl} class="w-full h-full block"></canvas>

        <!-- Dimmed left trimmed region -->
        <div
          class="pointer-events-none absolute inset-y-0 left-0 bg-slate-900/12 dark:bg-black/48"
          style:width={`${startPct}%`}
        ></div>

        <!-- Dimmed right trimmed region -->
        <div
          class="pointer-events-none absolute inset-y-0 right-0 bg-slate-900/12 dark:bg-black/48"
          style:width={`${Math.max(0, 100 - endPct)}%`}
        ></div>

        <!-- Draggable Selected Trim Window -->
        <div
          role="presentation"
          onpointerdown={(e) => startDrag('window', e)}
          onpointermove={handlePointerMove}
          onpointerup={handlePointerUp}
          class="absolute inset-y-0 border-y-2 border-indigo-500/80 dark:border-indigo-400/80 bg-indigo-500/8 cursor-grab active:cursor-grabbing"
          style:left={`${startPct}%`}
          style:width={`${Math.max(1, endPct - startPct)}%`}
        >
          <!-- Start Handle -->
          <div
            role="slider"
            tabindex="0"
            aria-label="Inicio del recorte de audio"
            aria-valuemin={0}
            aria-valuemax={audioTrack.trimEnd}
            aria-valuenow={audioTrack.trimStart}
            onpointerdown={(e) => startDrag('start', e)}
            onpointermove={handlePointerMove}
            onpointerup={handlePointerUp}
            onkeydown={(e) => handleHandleKeydown('start', e)}
            class="absolute inset-y-0 -left-1.5 w-3.5 bg-linear-to-b from-indigo-600 to-violet-600 dark:from-indigo-500 dark:to-cyan-500 hover:brightness-110 rounded-l-md cursor-ew-resize flex items-center justify-center shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <div class="w-0.5 h-5 rounded-full bg-white/90"></div>
          </div>

          <!-- End Handle -->
          <div
            role="slider"
            tabindex="0"
            aria-label="Fin del recorte de audio"
            aria-valuemin={audioTrack.trimStart}
            aria-valuemax={audioTrack.duration}
            aria-valuenow={audioTrack.trimEnd}
            onpointerdown={(e) => startDrag('end', e)}
            onpointermove={handlePointerMove}
            onpointerup={handlePointerUp}
            onkeydown={(e) => handleHandleKeydown('end', e)}
            class="absolute inset-y-0 -right-1.5 w-3.5 bg-linear-to-b from-indigo-600 to-violet-600 dark:from-indigo-500 dark:to-cyan-500 hover:brightness-110 rounded-r-md cursor-ew-resize flex items-center justify-center shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <div class="w-0.5 h-5 rounded-full bg-white/90"></div>
          </div>
        </div>

        <!-- Live Playhead Line -->
        {#if audioPlayheadPct !== null && (isPlaying || currentTime > 0)}
          <div
            class="pointer-events-none absolute inset-y-0 w-0.5 bg-indigo-600 dark:bg-cyan-300 shadow-[0_0_8px_rgba(34,211,238,0.6)]"
            style:left={`${audioPlayheadPct}%`}
          ></div>
        {/if}

        <!-- Corner Time Stamps -->
        <div
          class="pointer-events-none absolute bottom-1.5 left-2.5 text-[10px] font-mono tabular-nums text-slate-600 dark:text-slate-300 bg-white/75 dark:bg-slate-950/75 backdrop-blur-sm px-1.5 py-0.5 rounded"
        >
          Inicio {formatTime(audioTrack.trimStart)}
        </div>
        <div
          class="pointer-events-none absolute bottom-1.5 right-2.5 text-[10px] font-mono tabular-nums text-slate-600 dark:text-slate-300 bg-white/75 dark:bg-slate-950/75 backdrop-blur-sm px-1.5 py-0.5 rounded"
        >
          Fin {formatTime(audioTrack.trimEnd)} / {formatTime(audioTrack.duration)}
        </div>
      </div>

      <!-- Compact Inline Volume, Audition & Loop Bar -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-2.5 min-w-55 flex-1 max-w-sm">
          <button
            type="button"
            onclick={onToggleAudition}
            aria-label={isAuditioningAudio ? 'Detener prueba de recorte' : 'Escuchar recorte de audio'}
            title={isAuditioningAudio ? 'Detener recorte' : 'Escuchar recorte musical'}
            class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 {isAuditioningAudio
              ? 'aurora-btn-primary'
              : 'bg-white/65 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/8 text-slate-700 dark:text-slate-200 hover:border-indigo-300 dark:hover:border-indigo-400/40'}"
          >
            <Icon name={isAuditioningAudio ? 'pause' : 'play'} size={12} />
            <span>{isAuditioningAudio ? 'Detener' : 'Probar'}</span>
          </button>

          <button
            type="button"
            onclick={() => onUpdateAudio({ muted: !audioTrack.muted })}
            aria-label={audioTrack.muted ? 'Activar sonido' : 'Silenciar música'}
            class="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-indigo-500/10 transition-colors cursor-pointer"
          >
            <Icon name={audioTrack.muted || audioTrack.volume === 0 ? 'volume-mute' : 'volume'} size={16} />
          </button>

          <input
            type="range"
            min="0"
            max="1.5"
            step="0.05"
            value={audioTrack.muted ? 0 : audioTrack.volume}
            oninput={(e) => {
              const val = parseFloat((e.currentTarget as HTMLInputElement).value);
              onUpdateAudio({ volume: val, muted: val === 0 });
            }}
            aria-label="Volumen de la música"
            class="studio-slider flex-1"
          />

          <span class="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 w-10 text-right">
            {audioTrack.muted ? '0%' : `${Math.round(audioTrack.volume * 100)}%`}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onclick={() => onUpdateAudio({ loop: !audioTrack.loop })}
            aria-pressed={audioTrack.loop}
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap {audioTrack.loop
              ? 'bg-indigo-500/14 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500/25'
              : 'bg-white/60 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400'}"
          >
            <Icon name="repeat" size={13} />
            <span>Loop musical: {audioTrack.loop ? 'Sí' : 'No'}</span>
          </button>

          <button
            type="button"
            onclick={() => onUpdateAudio({ fadeIn: !audioTrack.fadeIn, fadeOut: !audioTrack.fadeOut })}
            aria-pressed={audioTrack.fadeIn || audioTrack.fadeOut}
            class="px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap {audioTrack.fadeIn || audioTrack.fadeOut
              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-sm'
              : 'bg-white/60 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400'}"
          >
            Entrada/Salida suave
          </button>
        </div>
      </div>

      <!-- Quick Music Library Switcher -->
      <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-indigo-500/10 dark:border-white/6">
        <span class="text-xs text-slate-500 dark:text-slate-400 mr-1">
          {isLoadingAudio ? 'Cargando pista...' : 'Biblioteca de música:'}
        </span>
        {#each MUSIC_LIBRARY as track (track.id)}
          {@const isCurrentTrack = audioTrack.libraryTrackId === track.id}
          <button
            type="button"
            onclick={() => onLoadSampleAudio(track.id)}
            disabled={isLoadingAudio}
            aria-pressed={isCurrentTrack}
            title={track.shortDesc}
            class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap border disabled:opacity-50 {isCurrentTrack
              ? 'border-indigo-500/65 bg-indigo-600/14 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-200 shadow-xs'
              : 'border-slate-200/75 dark:border-white/8 bg-white/50 dark:bg-slate-900/40 text-slate-600 dark:text-slate-300 hover:border-indigo-400/50 hover:text-indigo-600 dark:hover:text-indigo-200'}"
          >
            <Icon name="music" size={11} />
            <span>{track.label}</span>
          </button>
        {/each}
      </div>

      {#if totalVideoDuration > 0 && selectedClipDuration + 0.15 < totalVideoDuration}
        <p class="text-xs text-slate-500 dark:text-slate-400">
          {#if audioTrack.loop}
            El fragmento musical ({formatTime(selectedClipDuration)}) es más corto que el video ({formatTime(totalVideoDuration)}) y se repetirá en bucle automáticamente.
          {:else}
            El fragmento musical ({formatTime(selectedClipDuration)}) terminará antes del final del video ({formatTime(totalVideoDuration)}). Activa el bucle o amplía el recorte.
          {/if}
        </p>
      {:else if totalVideoDuration > 0 && selectedClipDuration > totalVideoDuration + 0.15}
        <p class="text-xs text-amber-500 dark:text-amber-400">
          {#if isCoveringAudio}
            El audio ({formatTime(selectedClipDuration)}) es más largo que las fotos ({formatTime(totalVideoDuration)}). En vista previa las fotos se repiten hasta cubrir el audio; al exportar a video se usará solo la duración de las fotos.
          {:else}
            El audio ({formatTime(selectedClipDuration)}) supera la duración de las fotos ({formatTime(totalVideoDuration)}). Activa «Cubrir audio» en el reproductor para repetir las fotos en vista previa o recorta la canción.
          {/if}
        </p>
      {/if}
    </div>
  {/if}
</section>
