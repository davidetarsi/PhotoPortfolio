import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProjectsPreviewServer, runProjectsPreview } from './projects-preview-server.js';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDirectory, '..');

if (process.argv.slice(2).length > 0) {
  console.error('projects:preview non accetta argomenti.');
  process.exitCode = 1;
} else {
  await runProjectsPreview({
    createServer: () => createProjectsPreviewServer({ root }),
    log: console.log,
    registerSignal: (signal, handler) =>
      process.once(signal, () => {
        void handler().catch(error => {
          console.error(error.message);
          process.exitCode = 1;
        });
      }),
  }).catch(error => {
    if (error.code === 'EADDRINUSE') {
      console.error('La porta 4175 è già occupata. Chiudi il processo locale che la usa e riprova.');
    } else if (error.code === 'EPERM' || error.code === 'EACCES') {
      console.error(
        'Il sandbox o il sistema ha negato il bind locale su 127.0.0.1:4175. Non esporre il server su un altro host.',
      );
    } else {
      console.error(error.message);
    }
    process.exitCode = 1;
  });
}
