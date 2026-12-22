import React, { useId, useState } from 'react';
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
  const patternUid = useId().replace(/:/g, '');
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
                  : wallpaper.id === 'carbon-weave'
                  ? '12px 12px, 12px 12px, 12px 12px, 12px 12px, 100% 100%'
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

      {wallpaper.patternVariant === 'hex-mesh' && (
        <svg className="w-full h-full" aria-hidden="true">
          <defs>
            <pattern
              id={`wp-hex-${patternUid}`}
              width={isThumbnail ? 28 : 56}
              height={isThumbnail ? 48.5 : 97}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={
                  isThumbnail
                    ? 'M14 0 L28 8 L28 24.25 L14 32.25 L0 24.25 L0 8 Z M14 32.25 L14 48.5 M28 24.25 L28 40.5 L14 48.5 L0 40.5 L0 24.25'
                    : 'M28 0 L56 16 L56 48.5 L28 64.5 L0 48.5 L0 16 Z M28 64.5 L28 97 M56 48.5 L56 81 L28 97 L0 81 L0 48.5'
                }
                fill="none"
                stroke="rgba(94, 234, 212, 0.14)"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#wp-hex-${patternUid})`} />
        </svg>
      )}

      {wallpaper.patternVariant === 'isometric-grid' && (
        <svg className="w-full h-full" aria-hidden="true">
          <defs>
            <pattern
              id={`wp-iso-${patternUid}`}
              width={isThumbnail ? 24 : 48}
              height={isThumbnail ? 28 : 56}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={
                  isThumbnail
                    ? 'M12 0 L24 7 L12 14 L0 7 Z M0 7 L0 21 L12 28 L24 21 L24 7 M12 14 L12 28'
                    : 'M24 0 L48 14 L24 28 L0 14 Z M0 14 L0 42 L24 56 L48 42 L48 14 M24 28 L24 56'
                }
                fill="none"
                stroke="rgba(165, 180, 252, 0.13)"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#wp-iso-${patternUid})`} />
        </svg>
      )}

      {wallpaper.patternVariant === 'diagonal-grid' && (
        <svg className="w-full h-full" aria-hidden="true">
          <defs>
            <pattern
              id={`wp-diag-${patternUid}`}
              width={isThumbnail ? 20 : 40}
              height={isThumbnail ? 20 : 40}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={
                  isThumbnail
                    ? 'M0 20 L20 0 M0 0 L20 20'
                    : 'M0 40 L40 0 M0 0 L40 40'
                }
                fill="none"
                stroke="rgba(148, 197, 255, 0.11)"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#wp-diag-${patternUid})`} />
        </svg>
      )}

      {wallpaper.patternVariant === 'radial-sonar' && (
        <svg
          viewBox="0 0 1200 700"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full"
          aria-hidden="true"
        >
          <g fill="none" stroke="rgba(103, 232, 249, 0.13)" strokeWidth={isThumbnail ? '2.2' : '1.2'}>
            <circle cx="980" cy="140" r="110" strokeOpacity="0.22" />
            <circle cx="980" cy="140" r="210" strokeOpacity="0.18" />
            <circle cx="980" cy="140" r="320" strokeOpacity="0.15" />
            <circle cx="980" cy="140" r="440" strokeOpacity="0.12" />
            <circle cx="980" cy="140" r="570" strokeOpacity="0.10" />
            <circle cx="980" cy="140" r="720" strokeOpacity="0.08" />
            <circle cx="980" cy="140" r="880" strokeOpacity="0.06" />
          </g>
        </svg>
      )}

      {wallpaper.patternVariant === 'micro-plus' && (
        <svg className="w-full h-full" aria-hidden="true">
          <defs>
            <pattern
              id={`wp-plus-${patternUid}`}
              width={isThumbnail ? 18 : 36}
              height={isThumbnail ? 18 : 36}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={
                  isThumbnail
                    ? 'M9 6 L9 12 M6 9 L12 9'
                    : 'M18 14 L18 22 M14 18 L22 18'
                }
                fill="none"
                stroke="rgba(167, 243, 208, 0.16)"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#wp-plus-${patternUid})`} />
        </svg>
      )}

      {wallpaper.patternVariant === 'chevron-weave' && (
        <svg className="w-full h-full" aria-hidden="true">
          <defs>
            <pattern
              id={`wp-chev-${patternUid}`}
              width={isThumbnail ? 28 : 56}
              height={isThumbnail ? 16 : 32}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={
                  isThumbnail
                    ? 'M0 12 L14 4 L28 12'
                    : 'M0 24 L28 8 L56 24'
                }
                fill="none"
                stroke="rgba(203, 213, 225, 0.11)"
                strokeWidth="1.1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#wp-chev-${patternUid})`} />
        </svg>
      )}

      {wallpaper.patternVariant === 'tri-mesh' && (
        <svg className="w-full h-full" aria-hidden="true">
          <defs>
            <pattern
              id={`wp-tri-${patternUid}`}
              width={isThumbnail ? 28 : 56}
              height={isThumbnail ? 24 : 48}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={
                  isThumbnail
                    ? 'M0 24 L14 0 L28 24 Z M0 0 L28 0 M0 24 L28 24'
                    : 'M0 48 L28 0 L56 48 Z M0 0 L56 0 M0 48 L56 48'
                }
                fill="none"
                stroke="rgba(147, 197, 253, 0.11)"
                strokeWidth="0.9"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#wp-tri-${patternUid})`} />
        </svg>
      )}

      {wallpaper.patternVariant === 'circuit-trace' && (
        <svg className="w-full h-full" aria-hidden="true">
          <defs>
            <pattern
              id={`wp-pcb-${patternUid}`}
              width={isThumbnail ? 48 : 96}
              height={isThumbnail ? 48 : 96}
              patternUnits="userSpaceOnUse"
            >
              <g
                fill="none"
                stroke="rgba(52, 211, 153, 0.14)"
                strokeWidth={isThumbnail ? '0.9' : '1.2'}
              >
                <path d={isThumbnail ? 'M0 12 H16 L24 20 H48' : 'M0 24 H32 L48 40 H96'} />
                <path d={isThumbnail ? 'M12 0 V8 L20 16 V32 L28 40 V48' : 'M24 0 V16 L40 32 V64 L56 80 V96'} />
                <path d={isThumbnail ? 'M36 0 V12 L30 18 H24' : 'M72 0 V24 L60 36 H48'} />
                <circle cx={isThumbnail ? 16 : 32} cy={isThumbnail ? 12 : 24} r={isThumbnail ? 1.6 : 2.5} fill="rgba(52, 211, 153, 0.22)" />
                <circle cx={isThumbnail ? 20 : 40} cy={isThumbnail ? 32 : 64} r={isThumbnail ? 1.6 : 2.5} fill="rgba(52, 211, 153, 0.22)" />
                <circle cx={isThumbnail ? 30 : 60} cy={isThumbnail ? 18 : 36} r={isThumbnail ? 1.6 : 2.5} fill="rgba(52, 211, 153, 0.22)" />
              </g>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#wp-pcb-${patternUid})`} />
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
