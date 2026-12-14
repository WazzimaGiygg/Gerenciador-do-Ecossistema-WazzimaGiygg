import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'anti-tracking-headers',
        configureServer(server) {
          server.middlewares.use((_req, res, next) => {
            res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet, nocache, noimageindex, noimageai, noai');
            res.setHeader('X-Archive-Control', 'no-archive');
            res.setHeader('X-No-Archive', '1');
            res.setHeader('Referrer-Policy', 'no-referrer');
            res.setHeader(
              'Permissions-Policy',
              'interest-cohort=(), browsing-topics=(), run-ad-auction=(), join-ad-interest-group=(), attribution-reporting=(), private-aggregation=(), shared-storage=(), camera=(), microphone=(), geolocation=(), usb=(), bluetooth=(), payment=(), hid=(), serial=(), screen-wake-lock=(), idle-detection=(), display-capture=()'
            );
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
            res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
            res.setHeader('X-DNS-Prefetch-Control', 'off');
            res.setHeader('Cross-Origin-Opener-Policy', 'unsafe-none');
            res.setHeader('X-Privacy-Compliance', 'LGPD-13709-2018; MarcoCivil-12965-2014');
            next();
          });
        },
        configurePreviewServer(server) {
          server.middlewares.use((_req, res, next) => {
            res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet, nocache, noimageindex, noimageai, noai');
            res.setHeader('X-Archive-Control', 'no-archive');
            res.setHeader('X-No-Archive', '1');
            res.setHeader('Referrer-Policy', 'no-referrer');
            res.setHeader(
              'Permissions-Policy',
              'interest-cohort=(), browsing-topics=(), run-ad-auction=(), join-ad-interest-group=(), attribution-reporting=(), private-aggregation=(), shared-storage=(), camera=(), microphone=(), geolocation=(), usb=(), bluetooth=(), payment=(), hid=(), serial=(), screen-wake-lock=(), idle-detection=(), display-capture=()'
            );
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
            res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
            res.setHeader('X-DNS-Prefetch-Control', 'off');
            res.setHeader('Cross-Origin-Opener-Policy', 'unsafe-none');
            res.setHeader('X-Privacy-Compliance', 'LGPD-13709-2018; MarcoCivil-12965-2014');
            next();
          });
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      allowedHosts: true,
      cors: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: {
      allowedHosts: true,
      cors: true,
    },
  };
});
