// The site's Worker: the template's, plus the software projects (docs/dashboard-extensions.md).
// wrangler.json names this file as `main`.
import { createWorker } from '../src/worker/create-worker.js';
import { software } from './software/data/collection.js';

export default createWorker({ collections: [software] });
