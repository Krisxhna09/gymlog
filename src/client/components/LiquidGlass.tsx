import React, { useEffect, useState } from 'react';

/**
 * Liquid glass support for the control material in styles.css:
 * - a sheen that follows the pointer across any glass capsule (--gx / --gy);
 * - in Chromium, lens filters that bend the backdrop at a capsule's rim
 *   (`backdrop-filter: url(#lg-lens)`). Other browsers keep the frosted glass.
 */

const GLASS_SELECTOR = '.btn, .btn-icon, .chip';

/** Displacement map whose rim pulls the backdrop inward, like the bevel of a glass capsule. */
function buildLensMap(xBand: number, yBand: number): string | null {
  const width = 256;
  const height = 96;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const image = ctx.createImageData(width, height);
  // Strongest at the rim, fading to nothing a band's width inside it.
  const bend = (t: number) => t * t;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const dy = v < yBand ? bend(1 - v / yBand) : v > 1 - yBand ? -bend(1 - (1 - v) / yBand) : 0;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const dx = u < xBand ? bend(1 - u / xBand) : u > 1 - xBand ? -bend(1 - (1 - u) / xBand) : 0;
      const i = (y * width + x) * 4;
      image.data[i] = Math.round(128 + dx * 127);
      image.data[i + 1] = Math.round(128 + dy * 127);
      image.data[i + 2] = 128;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

function isChromium(): boolean {
  const nav = navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } };
  return Boolean(nav.userAgentData?.brands?.some((b) => /Chromium/i.test(b.brand)));
}

export const LiquidGlass: React.FC = () => {
  const [maps, setMaps] = useState<{ lens: string; wide: string } | null>(null);

  useEffect(() => {
    if (!isChromium()) return;
    const lens = buildLensMap(0.16, 0.34);
    const wide = buildLensMap(0.05, 0.3);
    if (lens && wide) setMaps({ lens, wide });
  }, []);

  // Switch the lens on only once its filters are in the document.
  useEffect(() => {
    if (!maps) return;
    const root = document.documentElement;
    root.classList.add('lg-refract');
    return () => root.classList.remove('lg-refract');
  }, [maps]);

  useEffect(() => {
    const glassAt = (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLElement>(GLASS_SELECTOR) : null;

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const el = glassAt(e.target);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      el.style.setProperty('--gx', `${(((e.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`);
      el.style.setProperty('--gy', `${(((e.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`);
    };

    const onOut = (e: PointerEvent) => {
      const el = glassAt(e.target);
      if (!el) return;
      if (e.relatedTarget instanceof Node && el.contains(e.relatedTarget)) return;
      el.style.removeProperty('--gx');
      el.style.removeProperty('--gy');
    };

    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerout', onOut, { passive: true });
    return () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerout', onOut);
    };
  }, []);

  if (!maps) return null;

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="0"
      height="0"
      style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' }}
    >
      <filter id="lg-lens" x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
        <feImage href={maps.lens} preserveAspectRatio="none" result="map" />
        <feDisplacementMap in="SourceGraphic" in2="map" scale="14" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <filter id="lg-lens-wide" x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
        <feImage href={maps.wide} preserveAspectRatio="none" result="map" />
        <feDisplacementMap in="SourceGraphic" in2="map" scale="18" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
};
