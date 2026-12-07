// Fit a title using unscaled layout measurements so route transition transforms do not affect it.
export function fitText(el, { maxWidth, maxHeight, minPx = 22, maxPx = 144, maxLines = 2 } = {}) {
  if (!el) return minPx;
  const words = [...el.querySelectorAll('.fit-title-word, .photo-title-word, .transition-title-word')];
  const apply = (size) => { el.style.fontSize = `${size}px`; };
  const fitsAt = (size) => {
    apply(size);
    const wordFits = words.every((word) => word.offsetWidth <= maxWidth + 1);
    const lineTops = new Set(words.map((word) => word.offsetTop));
    const tops = words.map((word) => word.offsetTop);
    const textTop = tops.length ? Math.min(...tops) : 0;
    const textBottom = words.length
      ? Math.max(...words.map((word) => word.offsetTop + word.offsetHeight))
      : el.offsetTop + el.offsetHeight;
    return wordFits && textBottom - textTop <= maxHeight + 1 && lineTops.size <= maxLines;
  };
  let low = minPx, high = maxPx, best = minPx;
  for (let i = 0; i < 12; i++) {
    const size = (low + high) / 2;
    if (fitsAt(size)) { best = size; low = size; } else high = size;
  }
  // A newly displayed SplitText card can report stale line offsets for its first
  // layout pass. Recheck the range at pixel intervals before falling back to minPx.
  if (best <= minPx && maxPx > minPx) {
    const step = Math.max(1, (maxPx - minPx) / 96);
    for (let size = maxPx; size >= minPx; size -= step) {
      if (fitsAt(size)) { best = size; break; }
    }
  }
  apply(best);
  return best;
}

export function observeFit(el, measure) {
  let frame = 0;
  const run = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
  window.addEventListener('resize', run, { passive: true });
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(run);
  observer?.observe(el);
  document.fonts?.ready.then(run);
  return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', run); observer?.disconnect(); };
}
