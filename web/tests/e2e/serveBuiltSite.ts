/// <reference types="node" />
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import type { BuiltSite } from './builtSite';

/** The path the page has on GitHub Pages. */
const PREFIX = '/AuroraTranslations/';
const OK = 200;
const NOT_FOUND = 404;
const SERVER_ERROR = 500;
const TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.xml': 'application/xml; charset=utf-8',
};

/** Serves the files of `folder` below the prefix, and nothing anywhere else. */
export async function serveBuiltSite(folder: string): Promise<BuiltSite> {
  const root = resolve(folder);
  const missing: string[] = [];
  const server = createServer((request, response) => {
    const path = new URL(request.url ?? '/', 'http://localhost').pathname;
    const answer = (status: number) => {
      response.statusCode = status;
      response.end();
    };
    let name = path.slice(PREFIX.length);
    if (name === '') {
      name = 'index.html';
    }
    const file = join(root, name);
    if (!path.startsWith(PREFIX) || !file.startsWith(root + sep)) {
      missing.push(path);
      answer(NOT_FOUND);
      return;
    }
    readFile(file).then(
      (content) => {
        response.writeHead(OK, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
        response.end(content);
      },
      (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') {
          missing.push(path);
          answer(NOT_FOUND);
          return;
        }
        console.error(error);
        answer(SERVER_ERROR);
      },
    );
  });
  await new Promise<void>((listening, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', listening);
  });
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('The built site has no port.');
  }
  return {
    url: `http://127.0.0.1:${address.port}${PREFIX}`,
    missing,
    close: () =>
      new Promise<void>((closed, reject) => {
        server.closeAllConnections();
        server.close((error) => {
          if (error === undefined) {
            closed();
          } else {
            reject(error);
          }
        });
      }),
  };
}
