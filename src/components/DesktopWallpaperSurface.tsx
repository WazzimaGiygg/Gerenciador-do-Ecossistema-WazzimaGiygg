import React, { useState } from 'react';
import { DesktopWallpaperOption } from '../config/desktopCatalog';

interface DesktopWallpaperSurfaceProps {
  wallpaper: DesktopWallpaperOption;
  variant?: 'desktop' | 'thumbnail';
  className?: string;
}

/**
 * Renders the visual background for a desktop wallpaper option (photo with
 * fallback gradient + legibility scrim, layered CSS gradient, or crisp inline
 * SVG geometric pattern). Zero external URLs or data URIs.
 */
export const DesktopWallpaperSurface: React.FC<DesktopWallpaperSurfaceProps> = ({
  wallpaper,
  variant = 'desktop',
  className = '',
}) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(wallpaper.imageSrc && failedSrc !== wallpaper.imageSrc);
  const isThumbnail = variant === 'thumbnail';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden ${className}`}
      style={{
        background: wallpaper.backgroundCss,
        ...(wallpaper.backgroundSize
          ? {
              backgroundSize: isThumbnail
                ? wallpaper.id === 'blueprint'
                  ? '36px 36px, 36px 36px, 12px 12px, 12px 12px, 100% 100%'
                  : '10px 10px, 100% 100%, 100% 100%'
                : wallpaper.backgroundSize,
            }
          : {}),
      }}
    >
      {showImage && wallpaper.imageSrc && (
        <img
          src={wallpaper.imageSrc}
          alt=""
          loading={isThumbnail ? 'lazy' : 'eager'}
          decoding={isThumbnail ? 'async' : 'sync'}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(wallpaper.imageSrc || null)}
          className="w-full h-full object-cover object-center"
        />
      )}

      {wallpaper.patternVariant === 'topo' && (
        <svg
          viewBox="0 0 1200 700"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full"
          aria-hidden="true"
        >
          <g fill="none" stroke="rgba(148, 210, 189, 0.14)" strokeWidth={isThumbnail ? '2.2' : '1.4'}>
            <path d="M-80 120 C 180 60, 320 210, 560 170 S 940 40, 1280 130" />
            <path d="M-80 190 C 160 130, 360 280, 590 230 S 960 110, 1280 200" />
            <path d="M-80 265 C 200 195, 390 340, 620 295 S 990 185, 1280 275" />
            <path d="M-80 340 C 220 270, 420 410, 650 365 S 1010 250, 1280 355" />
            <path d="M-80 420 C 190 350, 430 480, 690 430 S 1020 325, 1280 435" />
            <path d="M-80 505 C 220 440, 460 560, 720 505 S 1040 405, 1280 520" />
            <path d="M-80 595 C 240 535, 480 630, 760 580 S 1060 495, 1280 605" />
            <ellipse cx="910" cy="210" rx="190" ry="88" strokeOpacity="0.18" />
            <ellipse cx="910" cy="210" rx="125" ry="54" strokeOpacity="0.22" />
            <ellipse cx="910" cy="210" rx="64" ry="26" strokeOpacity="0.28" />
            <ellipse cx="260" cy="510" rx="220" ry="96" strokeOpacity="0.16" />
            <ellipse cx="260" cy="510" rx="140" ry="58" strokeOpacity="0.20" />
            <ellipse cx="260" cy="510" rx="70" ry="28" strokeOpacity="0.24" />
          </g>
        </svg>
      )}

      {wallpaper.patternVariant === 'graphite-wave' && (
        <svg
          viewBox="0 0 1200 700"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full"
          aria-hidden="true"
        >
          <path
            d="M0 490 C 260 410, 520 560, 820 460 C 1010 398, 1120 350, 1200 320 L1200 700 L0 700 Z"
            fill="rgba(255, 255, 255, 0.035)"
          />
          <path
            d="M0 555 C 310 475, 590 620, 900 520 C 1060 468, 1140 430, 1200 405 L1200 700 L0 700 Z"
            fill="rgba(255, 255, 255, 0.045)"
          />
          <path
            d="M0 618 C 340 550, 660 660, 980 578 C 1090 550, 1155 520, 1200 500 L1200 700 L0 700 Z"
            fill="rgba(255, 255, 255, 0.055)"
          />
          <path
            d="M0 0 L1200 0 L1200 220 C 980 300, 740 160, 440 245 C 230 305, 95 260, 0 230 Z"
            fill="rgba(255, 255, 255, 0.025)"
          />
        </svg>
      )}

      {showImage && wallpaper.scrimCss && (
        <div
          className="absolute inset-0"
          style={{ background: wallpaper.scrimCss }}
        />
      )}
    </div>
  );
};
