import { defineConfig } from 'vite';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const ROUTE_REWRITES = new Map([
  ['/work', '/work/index.html'],
  ['/work.html', '/work/index.html'],
  ['/experience', '/experience/index.html'],
  ['/experience.html', '/experience/index.html'],
  ['/achievements', '/achievements/index.html'],
  ['/achievements.html', '/achievements/index.html'],
  ['/about', '/about/index.html'],
  ['/about.html', '/about/index.html'],
  ['/contact', '/contact/index.html'],
  ['/contact.html', '/contact/index.html'],
  ['/privacy', '/privacy.html'],
  ['/terms', '/terms.html'],
  ['/404', '/404.html']
]);

function multiPageRouteMiddleware(req, _res, next) {
  let url = req.url ? req.url.split('?')[0] : '';
  if (url.length > 1 && url.endsWith('/')) {
    url = url.slice(0, -1);
  }
  const target = ROUTE_REWRITES.get(url);
  if (target) {
    req.url = target;
  }
  next();
}

export default defineConfig({
  plugins: [
    {
      name: 'font-preload-injector',
      enforce: 'post',
      generateBundle(_, bundle) {
        const criticalFontHints = ['manrope-latin-600', 'inter-latin-400', 'inter-latin-500', 'Priestacy'];
        const preloadFiles = Object.keys(bundle).filter((fileName) =>
          (fileName.endsWith('.woff2') || fileName.endsWith('.otf')) &&
          criticalFontHints.some((hint) => fileName.includes(hint))
        );
        if (preloadFiles.length === 0) return;

        const preloadTags = preloadFiles
          .map((f) => {
            const mime = f.endsWith('.otf') ? 'font/otf' : 'font/woff2';
            return `    <link rel="preload" as="font" type="${mime}" href="/${f}" crossorigin>`;
          })
          .join('\n');

        for (const asset of Object.values(bundle)) {
          if (asset.type === 'asset' && asset.fileName.endsWith('.html') && typeof asset.source === 'string') {
            asset.source = asset.source.replace('</head>', `${preloadTags}\n  </head>`);
          }
        }
      }
    },
    {
      name: 'multi-page-dev-router',
      configureServer(server) {
        server.middlewares.use(multiPageRouteMiddleware);
      },
      configurePreviewServer(server) {
        server.middlewares.use(multiPageRouteMiddleware);
      }
    },
    {
      name: 'netlify-functions-dev',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          let url;
          try {
            url = new URL(req.url || '/', 'http://localhost');
          } catch {
            return next();
          }
          const pathname = url.pathname;

          let handlerFn = null;
          if (pathname === '/.netlify/functions/altcha' || pathname === '/api/altcha' || pathname === '/.netlify/functions/api/altcha') {
            const mod = await import('./netlify/functions/altcha.js');
            handlerFn = mod.handler;
          } else if (pathname === '/.netlify/functions/submit' || pathname === '/api/submit' || pathname === '/.netlify/functions/api/submit') {
            const mod = await import('./netlify/functions/submit.js');
            handlerFn = mod.handler;
          }

          if (!handlerFn) {
            return next();
          }

          try {
            const chunks = [];
            for await (const chunk of req) {
              chunks.push(chunk);
            }
            const rawBody = Buffer.concat(chunks).toString('utf8');

            const event = {
              httpMethod: req.method,
              headers: req.headers,
              queryStringParameters: Object.fromEntries(url.searchParams.entries()),
              body: rawBody
            };

            const result = await handlerFn(event);
            res.statusCode = result.statusCode || 200;
            for (const [key, val] of Object.entries(result.headers || {})) {
              res.setHeader(key, val);
            }
            res.end(result.body || '');
          } catch (err) {
            console.error('[VITE DEV FUNCTIONS ERROR]', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: false, message: err.message }));
          }
        });
      }
    }
  ],
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        work: resolve(__dirname, 'work/index.html'),
        experience: resolve(__dirname, 'experience/index.html'),
        achievements: resolve(__dirname, 'achievements/index.html'),
        about: resolve(__dirname, 'about/index.html'),
        contact: resolve(__dirname, 'contact/index.html'),
        privacy: resolve(__dirname, 'privacy.html'),
        terms: resolve(__dirname, 'terms.html'),
        notFound: resolve(__dirname, '404.html')
      }
    }
  }
});
