import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Connect, Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const ENGLISH_PATH = /^\/(\d+(?:\.\d+)*)\/EN-US\.xml(?:\?|$)/;
const NOT_FOUND = 404;
const SERVER_ERROR = 500;

/** The published site has `<version>/EN-US.xml` next to the page. Locally it comes from ../translations. */
function englishTexts(): Plugin {
  const serve: Connect.NextHandleFunction = (request, response, next) => {
    const version = ENGLISH_PATH.exec(request.url ?? '')?.[1];
    if (version === undefined) {
      next();
      return;
    }
    readFile(new URL(`../translations/${version}/EN-US.xml`, import.meta.url)).then(
      (content) => {
        response.setHeader('Content-Type', 'application/xml; charset=utf-8');
        response.end(content);
      },
      (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') {
          response.statusCode = NOT_FOUND;
          response.end();
          return;
        }
        console.error(error);
        response.statusCode = SERVER_ERROR;
        response.end(error.message);
      },
    );
  };
  return {
    name: 'english-texts',
    configureServer(server) {
      server.middlewares.use(serve);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serve);
    },
  };
}

/** Builds the WebAssembly whenever Vite or Vitest starts, so that none older than its sources is used. */
function webAssembly(): Plugin {
  let built = false;
  return {
    name: 'web-assembly',
    buildStart() {
      if (built) {
        return;
      }
      const script = fileURLToPath(new URL('./src/core/buildWasm.mjs', import.meta.url));
      execFileSync(process.execPath, [script], { stdio: 'inherit' });
      built = true;
    },
  };
}

/** The Aurora versions that have English texts. */
function englishVersions(): string[] {
  const translations = new URL('../translations/', import.meta.url);
  return readdirSync(translations).filter((name) => existsSync(new URL(`${name}/EN-US.xml`, translations)));
}

export default defineConfig({
  define: { __AURORA_VERSIONS__: JSON.stringify(englishVersions()) },
  // GitHub Pages serves the page from /AuroraTranslations/
  base: './',
  plugins: [webAssembly(), englishTexts()],
  test: { include: ['tests/**/*.test.ts'] },
});
