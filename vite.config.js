import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const assetsDir = path.resolve(__dirname, 'src/assets');
const pdfSourcePath = path.join(assetsDir, 'Comic1.pdf');

/**
 * Locate the OST file in src/assets (supports either .mp3 or .mp3.mpeg / .mpeg
 * so renaming from .mpeg to .mp3 never breaks the build).
 */
function resolveOstPath() {
  if (!fs.existsSync(assetsDir)) return null;
  const files = fs.readdirSync(assetsDir);
  const mp3 = files.find((f) => /\.mp3$/i.test(f));
  if (mp3) return path.join(assetsDir, mp3);
  const mpeg = files.find((f) => /\.mpeg$/i.test(f));
  if (mpeg) return path.join(assetsDir, mpeg);
  return null;
}

/**
 * Streams a static binary file with HTTP Range support (needed for seamless
 * audio looping/seeking in Safari & Chromium) and copies it into dist/ on build.
 */
function streamWithRange(req, res, filePath, contentType) {
  const stat = fs.statSync(filePath);
  const total = stat.size;
  res.setHeader('Content-Type', contentType);
  res.setHeader('Accept-Ranges', 'bytes');

  if (req.method === 'HEAD') {
    res.setHeader('Content-Length', String(total));
    res.statusCode = 200;
    res.end();
    return;
  }

  const range = req.headers.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match) {
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? parseInt(match[2], 10) : total - 1;
      if (start < total && end < total && start <= end) {
        res.statusCode = 206;
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(end - start + 1));
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }
  }

  res.statusCode = 200;
  res.setHeader('Content-Length', String(total));
  fs.createReadStream(filePath).pipe(res);
}

function comicAssetsPlugin() {
  const middleware = (req, res, next) => {
    const urlPath = (req.url || '').split('?')[0];
    if (urlPath === '/Comic1.pdf' && fs.existsSync(pdfSourcePath)) {
      streamWithRange(req, res, pdfSourcePath, 'application/pdf');
      return;
    }
    if (urlPath === '/ost.mp3') {
      const ostPath = resolveOstPath();
      if (ostPath && fs.existsSync(ostPath)) {
        streamWithRange(req, res, ostPath, 'audio/mpeg');
        return;
      }
    }
    next();
  };

  return {
    name: 'serve-and-bundle-comic-assets',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      if (!fs.existsSync(distDir)) return;
      if (fs.existsSync(pdfSourcePath)) {
        fs.copyFileSync(pdfSourcePath, path.join(distDir, 'Comic1.pdf'));
      }
      const ostPath = resolveOstPath();
      if (ostPath && fs.existsSync(ostPath)) {
        fs.copyFileSync(ostPath, path.join(distDir, 'ost.mp3'));
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [comicAssetsPlugin()],
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
  preview: {
    port: 4173,
    host: '127.0.0.1',
  },
});
