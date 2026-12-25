import { cpSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const standaloneRoot = join(projectRoot, '.next', 'standalone');
const publicRoot = join(projectRoot, 'public');
const staticRoot = join(projectRoot, '.next', 'static');

if (!existsSync(standaloneRoot)) {
  throw new Error('Next.js standalone output is missing after the production build.');
}
if (!existsSync(publicRoot)) {
  throw new Error('The public asset directory is missing.');
}
if (!existsSync(staticRoot)) {
  throw new Error('Next.js static build assets are missing.');
}

cpSync(publicRoot, join(standaloneRoot, 'public'), { recursive: true });
cpSync(staticRoot, join(standaloneRoot, '.next', 'static'), { recursive: true });
