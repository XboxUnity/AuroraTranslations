import { createServer } from 'node:net';
import { defineConfig } from '@playwright/test';

// The server's start builds the WebAssembly, which takes long the first time.
const SERVER_TIMEOUT = 600_000;

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close(() => {
        if (address === null || typeof address === 'string') {
          reject(new Error('No free port was found.'));
          return;
        }
        resolve(address.port);
      });
    });
  });
}

// The workers load this file again, so the port is chosen once and handed down.
process.env.E2E_PORT ??= String(await freePort());
const url = `http://127.0.0.1:${process.env.E2E_PORT}`;

export default defineConfig({
  testDir: 'tests/e2e',
  // A forgotten test.only would leave the other tests out and still pass.
  forbidOnly: Boolean(process.env.CI),
  // A rare failure can only be explained from what was recorded of it, and a retry would hide it.
  retries: 0,
  // test-results/ is ignored by git.
  outputDir: 'test-results',
  use: { baseURL: url, channel: 'chrome', trace: 'retain-on-failure' },
  webServer: {
    command: `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${process.env.E2E_PORT} --strictPort`,
    url,
    timeout: SERVER_TIMEOUT,
  },
});
