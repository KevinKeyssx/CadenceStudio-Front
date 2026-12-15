import {
  buildTransitionSequence,
  type AnimationId,
  type FitMode,
  type RenderConfig,
  type SlideItem,
} from './types';

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

export function getTotalDuration(slideCount: number, slideDuration: number): number {
  if (slideCount <= 0) return 0;
  return slideCount * slideDuration;
}

function drawFittedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  canvasW: number,
  canvasH: number,
  fitMode: FitMode,
  scale = 1,
  offsetX = 0,
  offsetY = 0
): void {
  const imgW = img.naturalWidth || img.width;
  const imgH = img.naturalHeight || img.height;
  if (!imgW || !imgH) return;

  const imgRatio = imgW / imgH;
  const canvasRatio = canvasW / canvasH;

  if (fitMode === 'contain') {
    // Draw soft darkened blurred fill behind image so contain framing looks editorial
    ctx.save();
    let bgW = canvasW;
    let bgH = canvasH;
    if (imgRatio > canvasRatio) {
      bgW = canvasH * imgRatio;
    } else {
      bgH = canvasW / imgRatio;
    }
    const bgX = (canvasW - bgW) / 2;
    const bgY = (canvasH - bgH) / 2;
    try {
      ctx.filter = 'blur(24px) brightness(0.45)';
    } catch {
      // Fallback if filter unsupported
    }
    ctx.drawImage(img, bgX - 24, bgY - 24, bgW + 48, bgH + 48);
    ctx.restore();
  }

  let drawW: number;
  let drawH: number;

  if (fitMode === 'cover') {
    if (imgRatio > canvasRatio) {
      drawH = canvasH;
      drawW = canvasH * imgRatio;
    } else {
      drawW = canvasW;
      drawH = canvasW / imgRatio;
    }
  } else {
    if (imgRatio > canvasRatio) {
      drawW = canvasW;
      drawH = canvasW / imgRatio;
    } else {
      drawH = canvasH;
      drawW = canvasH * imgRatio;
    }
  }

  const scaledW = drawW * scale;
  const scaledH = drawH * scale;
  const x = (canvasW - scaledW) / 2 + offsetX;
  const y = (canvasH - scaledH) / 2 + offsetY;

  ctx.drawImage(img, x, y, scaledW, scaledH);
}

export interface FrameStateInfo {
  currentSlideIndex: number;
  nextSlideIndex: number;
  inTransition: boolean;
  transitionProgress: number;
  activeAnimation: AnimationId | null;
}

export interface FrameRenderOptions {
	wrapSlides?	: boolean;
}

export function renderSlideshowFrame(
	ctx: CanvasRenderingContext2D,
	width: number,
	height: number,
	slides: SlideItem[],
	timeSec: number,
	config: RenderConfig,
	options?: FrameRenderOptions
): FrameStateInfo {
  ctx.save();
  ctx.fillStyle = config.bgColor || '#09090B';
  ctx.fillRect(0, 0, width, height);

  const validSlides = slides.filter((s) => s.img && s.loaded && !s.error);
  if (validSlides.length === 0) {
    ctx.restore();
    return {
      currentSlideIndex: 0,
      nextSlideIndex: 0,
      inTransition: false,
      transitionProgress: 0,
      activeAnimation: null,
    };
  }

  const count = validSlides.length;
  const slideDur = Math.max(0.6, config.slideDuration);
  const totalDur = count * slideDur;
  const shouldWrap: boolean = Boolean( options?.wrapSlides ) || config.loopSlideshow;
  const clampedTime = shouldWrap
    ? ((timeSec % totalDur) + totalDur) % totalDur
    : Math.min(Math.max(0, timeSec), Math.max(0, totalDur - 0.0001));

  const slideIndex = Math.min(count - 1, Math.floor(clampedTime / slideDur));
  const localTime = clampedTime - slideIndex * slideDur;
  const transDur = Math.min(config.transitionDuration, slideDur * 0.48);

  const hasNextTransition = count > 1 && (shouldWrap || slideIndex < count - 1);
  const nextIndex = (slideIndex + 1) % count;

  const transitionStart = slideDur - transDur;
  const inTransition = hasNextTransition && transDur > 0.02 && localTime >= transitionStart;
  const rawProgress = inTransition ? Math.min(1, Math.max(0, (localTime - transitionStart) / transDur)) : 0;

  const sequence = buildTransitionSequence(
    count,
    config.selectedAnimations,
    config.sequenceMode,
    config.randomSeed
  );
  const activeAnimation: AnimationId = sequence[slideIndex % sequence.length] || 'fade';

  const currentImg = validSlides[slideIndex].img!;
  const nextImg = validSlides[nextIndex].img!;

  // Subtle ambient Ken Burns drift during slide hold
  const ambientProgress = localTime / slideDur;
  const ambientScaleCurr = config.ambientMotion ? 1 + ambientProgress * 0.045 : 1;
  const ambientScaleNext = config.ambientMotion ? 1.0 : 1;

  if (!inTransition) {
    drawFittedImage(ctx, currentImg, width, height, config.fitMode, ambientScaleCurr);
    ctx.restore();
    return {
      currentSlideIndex: slideIndex,
      nextSlideIndex: nextIndex,
      inTransition: false,
      transitionProgress: 0,
      activeAnimation: null,
    };
  }

  const p = easeInOutCubic(rawProgress);
  const pOut = easeOutQuart(rawProgress);

  switch (activeAnimation) {
    case 'fade': {
      drawFittedImage(ctx, currentImg, width, height, config.fitMode, ambientScaleCurr);
      ctx.save();
      ctx.globalAlpha = p;
      drawFittedImage(ctx, nextImg, width, height, config.fitMode, ambientScaleNext);
      ctx.restore();
      break;
    }

    case 'slide-left': {
      ctx.save();
      ctx.translate(-width * 0.35 * p, 0);
      drawFittedImage(ctx, currentImg, width, height, config.fitMode, ambientScaleCurr);
      ctx.fillStyle = `rgba(0,0,0,${p * 0.35})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      ctx.save();
      ctx.translate(width * (1 - p), 0);
      drawFittedImage(ctx, nextImg, width, height, config.fitMode, ambientScaleNext);
      ctx.restore();
      break;
    }

    case 'slide-up': {
      ctx.save();
      const shrink = 1 - p * 0.06;
      ctx.translate(width / 2, height / 2);
      ctx.scale(shrink, shrink);
      ctx.translate(-width / 2, -height / 2);
      drawFittedImage(ctx, currentImg, width, height, config.fitMode, ambientScaleCurr);
      ctx.fillStyle = `rgba(0,0,0,${p * 0.3})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      ctx.save();
      ctx.translate(0, height * (1 - p));
      drawFittedImage(ctx, nextImg, width, height, config.fitMode, ambientScaleNext);
      ctx.restore();
      break;
    }

    case 'zoom-in': {
      ctx.save();
      drawFittedImage(ctx, currentImg, width, height, config.fitMode, ambientScaleCurr + p * 0.14);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = p;
      const incomingScale = 1.24 - pOut * 0.24;
      drawFittedImage(ctx, nextImg, width, height, config.fitMode, incomingScale);
      ctx.restore();
      break;
    }

    case 'zoom-out': {
      ctx.save();
      drawFittedImage(ctx, currentImg, width, height, config.fitMode, Math.max(0.86, ambientScaleCurr - p * 0.12));
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = p;
      const incomingScale = 0.8 + pOut * 0.2;
      drawFittedImage(ctx, nextImg, width, height, config.fitMode, incomingScale);
      ctx.restore();
      break;
    }

    case 'wipe-left': {
      drawFittedImage(ctx, currentImg, width, height, config.fitMode, ambientScaleCurr);

      const revealX = width * (1 - p);
      ctx.save();
      ctx.beginPath();
      ctx.rect(revealX, 0, width - revealX, height);
      ctx.clip();
      drawFittedImage(ctx, nextImg, width, height, config.fitMode, ambientScaleNext);
      ctx.restore();

      // Subtle cinematic divider gleam at wipe edge
      if (p > 0.02 && p < 0.98) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(revealX - 1, 0, 2, height);
        ctx.restore();
      }
      break;
    }

    case 'circle-reveal': {
      drawFittedImage(ctx, currentImg, width, height, config.fitMode, ambientScaleCurr);

      const maxRadius = Math.hypot(width / 2, height / 2) * 1.05;
      ctx.save();
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, maxRadius * p, 0, Math.PI * 2);
      ctx.clip();
      drawFittedImage(ctx, nextImg, width, height, config.fitMode, ambientScaleNext);
      ctx.restore();
      break;
    }

    case 'rotate-scale': {
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.rotate(p * 0.08);
      ctx.scale(1 + p * 0.1, 1 + p * 0.1);
      ctx.translate(-width / 2, -height / 2);
      drawFittedImage(ctx, currentImg, width, height, config.fitMode, ambientScaleCurr);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = p;
      ctx.translate(width / 2, height / 2);
      ctx.rotate((1 - p) * -0.14);
      const s = 0.78 + pOut * 0.22;
      ctx.scale(s, s);
      ctx.translate(-width / 2, -height / 2);
      drawFittedImage(ctx, nextImg, width, height, config.fitMode, ambientScaleNext);
      ctx.restore();
      break;
    }

    case 'split-blinds': {
      drawFittedImage(ctx, currentImg, width, height, config.fitMode, ambientScaleCurr);

      const blinds = 6;
      const stripW = width / blinds;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < blinds; i++) {
        const localDelay = (i / blinds) * 0.25;
        const localP = Math.min(1, Math.max(0, (rawProgress - localDelay) / (1 - localDelay)));
        const eased = easeInOutCubic(localP);
        const w = stripW * eased + 1;
        ctx.rect(i * stripW, 0, w, height);
      }
      ctx.clip();
      drawFittedImage(ctx, nextImg, width, height, config.fitMode, ambientScaleNext);
      ctx.restore();
      break;
    }

    case 'blur-dissolve': {
      const blurPeak = Math.sin(rawProgress * Math.PI) * 16;
      ctx.save();
      try {
        ctx.filter = `blur(${blurPeak.toFixed(1)}px)`;
      } catch {
        // Ignore if unsupported
      }
      drawFittedImage(ctx, currentImg, width, height, config.fitMode, ambientScaleCurr);
      ctx.globalAlpha = p;
      drawFittedImage(ctx, nextImg, width, height, config.fitMode, ambientScaleNext);
      ctx.restore();
      break;
    }
  }

  ctx.restore();

  return {
    currentSlideIndex: slideIndex,
    nextSlideIndex: nextIndex,
    inTransition: true,
    transitionProgress: rawProgress,
    activeAnimation,
  };
}
