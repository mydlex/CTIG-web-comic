import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootPdfPath = path.resolve(__dirname, 'Comic1.pdf');

/**
 * Serves root Comic1.pdf in dev/preview and copies it into dist/Comic1.pdf on build,
 * avoiding a duplicate 47 MB copy inside public/.
 */
function comicPdfPlugin() {
  const servePdfMiddleware = (req, res, next) => {
    const urlPath = (req.url || '').split('?')[0];
    if (urlPath === '/Comic1.pdf' && fs.existsSync(rootPdfPath)) {
      const stat = fs.statSync(rootPdfPath);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Accept-Ranges', 'bytes');
      if (req.method === 'HEAD') {
        res.statusCode = 200;
        res.end();
        return;
      }
      fs.createReadStream(rootPdfPath).pipe(res);
      return;
    }
    next();
  };

  return {
    name: 'serve-and-bundle-comic-pdf',
    configureServer(server) {
      server.middlewares.use(servePdfMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(servePdfMiddleware);
    },
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      if (fs.existsSync(rootPdfPath) && fs.existsSync(distDir)) {
        fs.copyFileSync(rootPdfPath, path.join(distDir, 'Comic1.pdf'));
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [comicPdfPlugin()],
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
  preview: {
    port: 4173,
    host: '127.0.0.1',
  },
});
