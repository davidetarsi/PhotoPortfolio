import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPhotographyPreviewServer } from './photography-preview-server.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const countIndex = process.argv.indexOf('--count');
const rawCount = countIndex >= 0 ? process.argv[countIndex + 1] : '8';
if (!/^\d+$/.test(rawCount) || Number(rawCount) > 30) {
  console.error('--count deve essere un intero da 0 a 30');
  process.exitCode = 2;
} else {
  const server = await createPhotographyPreviewServer({ root, count: Number(rawCount), port: 0 });
  let closing;
  const close = () => {
    closing ??= Promise.resolve(server.close());
    return closing;
  };
  try {
    await server.listen();
    const address = server.httpServer.address();
    console.log(`Preview fotografia demo (${rawCount} album): http://127.0.0.1:${address.port}/fotografia`);
    process.once('SIGINT', close);
    process.once('SIGTERM', close);
  } catch (error) {
    await close().catch(() => {});
    throw error;
  }
}
