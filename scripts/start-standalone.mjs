import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { loadEnvConfig } = require('@next/env');
const projectRoot = process.cwd();
const standaloneRoot = resolve(projectRoot, '.next', 'standalone');
const serverPath = resolve(standaloneRoot, 'server.js');

if (!existsSync(serverPath)) {
  throw new Error('Next.js standalone output is missing. Run the production build first.');
}

process.env.NODE_ENV = 'production';
loadEnvConfig(projectRoot, false);
process.chdir(standaloneRoot);
require(serverPath);
