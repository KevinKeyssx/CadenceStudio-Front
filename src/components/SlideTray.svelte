<script lang="ts">
  import { flip } from 'svelte/animate';
  import { fade, scale } from 'svelte/transition';
  import Icon from './Icon.svelte';
  import { ANIMATIONS, formatTime, type AnimationId, type SlideItem } from '../lib/types';

  let {
    slides,
    activeSlideIndex,
    slideDuration,
    transitionSequence,
    onAddFiles,
    onSelectSlide,
    onMoveSlide,
    onDuplicateSlide,
    onRemoveSlide,
    onClearAll,
    onRestoreSamples,
  }: {
    slides: SlideItem[];
    activeSlideIndex: number;
    slideDuration: number;
    transitionSequence: AnimationId[];
    onAddFiles: (files: FileList | File[]) => void;
    onSelectSlide: (index: number) => void;
    onMoveSlide: (fromIndex: number, toIndex: number) => void;
    onDuplicateSlide: (index: number) => void;
    onRemoveSlide: (id: string) => void;
    onClearAll: () => void;
    onRestoreSamples: () => void;
  } = $props();

  let fileInputEl: HTMLInputElement | undefined = $state();
  let isDragOverFiles = $state(false);
  let draggedIndex = $state<number | null>(null);
  let dragTargetIndex = $state<number | null>(null);

  export function triggerUpload() {
    fileInputEl?.click();
  }

  function handleFileChange(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      onAddFiles(input.files);
      input.value = '';
    }
  }

  function handleDropzoneDragOver(e: DragEvent) {
    if (e.dataTransfer?.types.includes('Files')) {
      e.preventDefault();
      isDragOverFiles = true;
    }
  }

  function handleDropzoneDragLeave(e: DragEvent) {
    if (e.currentTarget === e.target) {
      isDragOverFiles = false;
    }
  }

  function handleDropzoneDrop(e: DragEvent) {
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      e.preventDefault();
      isDragOverFiles = false;
      onAddFiles(e.dataTransfer.files);
    }
  }

  function handleTileDragStart(idx: number, e: DragEvent) {
    draggedIndex = idx;
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(idx));
    }
  }

  function handleTileDragOver(idx: number, e: DragEvent) {
    if (draggedIndex === null) return;
    e.preventDefault();
    dragTargetIndex = idx;
  }

  function handleTileDrop(idx: number, e: DragEvent) {
    if (draggedIndex === null) return;
    e.preventDefault();
    if (draggedIndex !== idx) {
      onMoveSlide(draggedIndex, idx);
    }
    draggedIndex = null;
    dragTargetIndex = null;
  }

  function handleTileDragEnd() {
    draggedIndex = null;
    dragTargetIndex = null;
  }

  function getAnimShortName(id: AnimationId | undefined): string {
    if (!id) return 'Fundido';
    return ANIMATIONS.find((a) => a.id === id)?.label ?? id;
  }
</script>

<section
  class="aurora-panel rounded-2xl p-4 sm:p-5 transition-all duration-200 {isDragOverFiles
    ? '!border-indigo-500 ring-2 ring-indigo-500/25'
    : ''}"
  ondragover={handleDropzoneDragOver}
  ondragleave={handleDropzoneDragLeave}
  ondrop={handleDropzoneDrop}
  aria-label="Carrusel de fotografías"
>
  <input
    bind:this={fileInputEl}
    type="file"
    accept="image/*"
    multiple
    class="hidden"
    onchange={handleFileChange}
  />

  <!-- Section Header -->
  <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
    <div class="flex items-baseline gap-2.5">
      <h2 class="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
        Fotografías de la secuencia
      </h2>
      <span class="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
        {slides.length} {slides.length === 1 ? 'imagen' : 'imágenes'} · {formatTime(slides.length * slideDuration)}
      </span>
    </div>

    <div class="flex items-center gap-2">
      {#if slides.length === 0}
        <button
          type="button"
          onclick={onRestoreSamples}
          class="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-indigo-500/10 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer whitespace-nowrap"
        >
          Cargar galería de muestra
        </button>
      {:else}
        <button
          type="button"
          onclick={onClearAll}
          class="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer whitespace-nowrap"
        >
          Vaciar todo
        </button>
      {/if}

      <button
        type="button"
        onclick={triggerUpload}
        class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-white hover:bg-indigo-950 dark:hover:bg-indigo-50 text-white dark:text-slate-950 text-xs font-semibold shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Icon name="plus" size={14} />
        Añadir fotos
      </button>
    </div>
  </div>

  <!-- Horizontal Filmstrip with FLIP animation -->
  <div class="flex items-stretch gap-3 overflow-x-auto pb-2 studio-scroll">
    {#each slides as slide, idx (slide.id)}
      <div
        animate:flip={{ duration: 260 }}
        in:scale={{ start: 0.92, duration: 180 }}
        out:fade={{ duration: 140 }}
        draggable="true"
        ondragstart={(e) => handleTileDragStart(idx, e)}
        ondragover={(e) => handleTileDragOver(idx, e)}
        ondrop={(e) => handleTileDrop(idx, e)}
        ondragend={handleTileDragEnd}
        class="group relative shrink-0 w-[162px] rounded-xl border overflow-hidden transition-all duration-150 select-none backdrop-blur-sm {activeSlideIndex === idx
          ? 'border-indigo-500/80 dark:border-indigo-400/80 ring-2 ring-indigo-500/20 dark:ring-indigo-400/25 bg-white/85 dark:bg-indigo-950/35 shadow-[0_8px_22px_-8px_rgba(99,102,241,0.35)]'
          : dragTargetIndex === idx
            ? 'border-indigo-400 border-dashed bg-indigo-50/50 dark:bg-indigo-950/30'
            : 'border-slate-200/70 dark:border-white/[0.08] hover:border-indigo-300/80 dark:hover:border-indigo-400/35 bg-white/55 dark:bg-slate-900/45'}"
      >
        <!-- Thumbnail Button -->
        <button
          type="button"
          onclick={() => onSelectSlide(idx)}
          class="relative block w-full aspect-[16/10] bg-slate-200 dark:bg-slate-800 overflow-hidden cursor-pointer focus-visible:outline-none"
        >
          {#if !slide.error}
            <img
              src={slide.url}
              alt={slide.name}
              referrerpolicy="no-referrer"
              class="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          {:else}
            <div class="w-full h-full flex flex-col items-center justify-center bg-slate-800 text-slate-400 p-2">
              <Icon name="image" size={18} />
              <span class="text-[11px] mt-1 truncate max-w-full">{slide.name}</span>
            </div>
          {/if}

          <!-- Scrim with index number -->
          <div
            class="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent flex items-end justify-between px-2 pb-1.5"
          >
            <span class="font-mono text-[11px] font-medium text-white tabular-nums">
              {String(idx + 1).padStart(2, '0')}
            </span>
            <span class="font-mono text-[10px] text-indigo-200/90 tabular-nums">
              {slideDuration.toFixed(1)}s
            </span>
          </div>
        </button>

        <!-- Hover quick reorder & delete overlay -->
        <div
          class="absolute top-1.5 right-1.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150"
        >
          {#if idx > 0}
            <button
              type="button"
              onclick={() => onMoveSlide(idx, idx - 1)}
              title="Mover a la izquierda"
              aria-label="Mover diapositiva a la izquierda"
              class="p-1 rounded-md bg-slate-950/65 hover:bg-indigo-600 backdrop-blur-md text-white transition-colors cursor-pointer"
            >
              <Icon name="chevron-left" size={12} />
            </button>
          {/if}
          {#if idx < slides.length - 1}
            <button
              type="button"
              onclick={() => onMoveSlide(idx, idx + 1)}
              title="Mover a la derecha"
              aria-label="Mover diapositiva a la derecha"
              class="p-1 rounded-md bg-slate-950/65 hover:bg-indigo-600 backdrop-blur-md text-white transition-colors cursor-pointer"
            >
              <Icon name="chevron-right" size={12} />
            </button>
          {/if}
          <button
            type="button"
            onclick={() => onDuplicateSlide(idx)}
            title="Duplicar foto"
            aria-label="Duplicar diapositiva"
            class="p-1 rounded-md bg-slate-950/65 hover:bg-indigo-600 backdrop-blur-md text-white transition-colors cursor-pointer"
          >
            <Icon name="copy" size={12} />
          </button>
          <button
            type="button"
            onclick={() => onRemoveSlide(slide.id)}
            title="Eliminar foto"
            aria-label="Eliminar diapositiva"
            class="p-1 rounded-md bg-slate-950/65 hover:bg-rose-600 backdrop-blur-md text-white transition-colors cursor-pointer"
          >
            <Icon name="trash" size={12} />
          </button>
        </div>

        <!-- Caption & Assigned Transition Label (Zero-Pill Clean Text) -->
        <div class="px-2.5 py-2 space-y-0.5">
          <p class="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
            {slide.name.replace(/\.[^.]+$/, '')}
          </p>
          <p class="text-[11px] truncate {activeSlideIndex === idx ? 'text-indigo-600 dark:text-indigo-300 font-medium' : 'text-slate-500 dark:text-slate-400'}">
            → {getAnimShortName(transitionSequence[idx])}
          </p>
        </div>
      </div>
    {/each}

    <!-- Add More Drop Tile -->
    <button
      type="button"
      onclick={triggerUpload}
      class="shrink-0 w-[140px] min-h-[144px] rounded-xl border border-dashed border-indigo-300/65 dark:border-slate-700/80 hover:border-indigo-500 dark:hover:border-indigo-400 bg-white/35 dark:bg-slate-900/25 hover:bg-indigo-500/[0.06] flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 transition-all cursor-pointer px-3 text-center"
    >
      <Icon name="upload" size={20} />
      <span class="text-xs font-medium">Subir o arrastrar fotos</span>
    </button>
  </div>
</section>
