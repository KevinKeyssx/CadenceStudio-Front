<div align="center">
  <img src="src/assets/logo/cadence-studio.avif" alt="Cadence Studio" height="72" />
  <h1>Cadence Studio</h1>
  <p>Estudio creativo en <strong>Svelte 5</strong> para animar secuencias de fotografías con transiciones cinematográficas, biblioteca musical con recorte de precisión, modo inmersivo a pantalla completa y exportación a <strong>Video HD</strong> o <strong>GIF animado</strong> — todo 100% en el navegador.</p>
</div>

---

## Características principales

### Escenario y reproducción
- **Vista previa en tiempo real** sobre HTML5 Canvas con soporte para formatos `16:9`, `1:1`, `9:16` y `4:3`, ajuste *Cubrir* / *Ajustar* y zoom continuo (*Ken Burns*).
- **10 transiciones configurables** con previsualización animada: *Fundido suave*, *Deslizar lateral*, *Elevación vertical*, *Zoom inmersivo*, *Apertura panorámica*, *Barrido cortina*, *Apertura iris*, *Giro dinámico*, *Persianas editoriales* y *Enfoque óptico*.
- **Orden de secuencia**: reproduce las transiciones elegidas **en orden cíclico** o en modo **aleatorio** (con semilla reproducible y botón para volver a mezclar).
- **Modo Cubrir audio**: cuando la música es más larga que las fotografías, las imágenes se repiten cíclicamente en la vista previa hasta cubrir todo el audio seleccionado (con interruptor para activarlo o desactivarlo).
- **Vista ampliada y Modo inmersivo (F11)**:
  - *Vista pantalla completa*: lightbox con controles rápidos.
  - *Modo inmersivo*: pantalla completa nativa del navegador (`Fullscreen API`) en **1080p**, sin encabezados, márgenes ni controles visibles (al mover el mouse aparece una `X` discreta durante 2 s; admite `Esc`, `Espacio` y flechas `← / →`).

### Carrusel de fotografías
- Arrastra y suelta imágenes o súbelas desde tu equipo.
- Reordena diapositivas mediante *drag & drop* o botones rápidos, duplica o elimina cualquier foto.
- Control independiente de **duración por foto** y **duración de transición**.

### Música, forma de onda y recorte
- **Editor visual de forma de onda (waveform)** interactivo para recortar el inicio y fin exacto de la pista, arrastrar la ventana de recorte o fijar su tamaño a la duración del video.
- **Biblioteca musical integrada (`src/musics/`)** que combina:
  - **Archivos de audio reales** descubiertos automáticamente (`.opus`, `.mp3`, `.wav`, `.ogg`, `.m4a`, `.aac`, `.flac`, `.webm`).
  - **Pistas sintetizadas offline** con Web Audio API (`Horizonte Ambiental`, `Pulso Lo-Fi Chill` y `Ascenso Cinemático`).
- Control de volumen (hasta 150%), silencio, prueba rápida (*Probar*), bucle musical (*Loop*) y fundidos suaves (*Fade In / Fade Out*).

### Exportación a Video y GIF
- **Video HD** (`WebM` / `MP4` según soporte del navegador) en `1080p`, `720p` o `480p` a `24`, `30` o `60 fps`, mezclando el audio recortado con sus fades y volumen.
  - Si el audio seleccionado supera la duración de las fotos, muestra un **modal de confirmación** avisando que en el video exportado no aplica la repetición automática de fotos y la música se cortará al finalizar la última imagen.
- **GIF animado** ligero en `Alta`, `Media` o `Ligera` (`10`, `12` o `15 fps`) generado en el cliente con `gifenc`.

### Diseño
- Tema **Aurora Studio** con **Modo Claro** y **Modo Oscuro** y superficies translúcidas con efecto *glassmorphism* (`backdrop-blur`).

---

## Stack tecnológico

- **Svelte 5** (Runes: `$state`, `$derived`, `$effect`) + **TypeScript**
- **Vite** + **Tailwind CSS v4** (`@tailwindcss/vite`)
- **Web Audio API** (`AudioContext`, `OfflineAudioContext`, `MediaStreamAudioDestinationNode`)
- **Canvas 2D API** + **MediaRecorder** + **gifenc**

---

## Estructura del proyecto

```text
src/
├── App.svelte                  # Estado principal, reproducción, navegación y modal de exportación
├── index.css                   # Tokens visuales Aurora Studio, glassmorphism y animaciones CSS
├── main.ts                     # Punto de entrada Svelte 5
├── assets/
│   ├── images/                 # Fotografías de muestra iniciales
│   └── logo/                   # Logo (cadence-studio.avif) y favicon (favicon.avif)
├── components/
│   ├── PreviewStage.svelte     # Lienzo de vista previa, scrubber, vista ampliada y Modo inmersivo
│   ├── SlideTray.svelte        # Carrusel horizontal de diapositivas con drag & drop
│   ├── AudioTrimEditor.svelte  # Waveform interactivo, recorte y selector de biblioteca musical
│   ├── InspectorPanel.svelte   # Panel de Animaciones, Audio y Exportación
│   └── Icon.svelte             # Íconos SVG propios
├── lib/
│   ├── types.ts                # Interfaces, configuración, animaciones y utilidades
│   ├── renderer.ts             # Motor de renderizado Canvas 2D y transiciones
│   ├── audio.ts                # Decodificación de audio, picos de onda y motor de reproducción
│   └── exporter.ts             # Exportación de Video (MediaRecorder) y GIF (gifenc)
└── musics/
    ├── index.ts                # Catálogo unificado (auto-descubrimiento de audios + pistas .ts)
    ├── horizonte-ambiental.ts  # Pista sintetizada ambiental
    ├── pulso-lofi-chill.ts     # Pista sintetizada Lo-Fi Chill
    ├── ascenso-cinematico.ts   # Pista sintetizada cinemática
    └── *.opus                  # Pistas de audio reales incluidas en la biblioteca
```

---

## Cómo agregar más música a la biblioteca

1. **Archivos de audio reales**: copia cualquier archivo `.opus`, `.mp3`, `.wav`, `.ogg`, `.m4a`, `.aac`, `.flac` o `.webm` dentro de `src/musics/`. Vite lo detectará automáticamente mediante `import.meta.glob` y aparecerá en **Biblioteca de música**.
2. **Pistas generadas en `.ts`**: crea un módulo que exporte un objeto `GeneratedMusicModule` en `src/musics/` y regístralo en el arreglo `GENERATED_MODULES` dentro de `src/musics/index.ts`.

---

## Requisitos y ejecución local

**Prerrequisitos:** Node.js y `pnpm`.

1. Instalar dependencias:
   ```bash
   pnpm install
   ```
2. Iniciar el servidor de desarrollo (puerto `3000`):
   ```bash
   pnpm run dev
   ```
3. Verificar tipos con TypeScript:
   ```bash
   pnpm run lint
   ```
4. Compilar para producción:
   ```bash
   pnpm run build
   ```
5. Previsualizar el build de producción:
   ```bash
   pnpm run preview
   ```
