import { execFileSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const dest = resolve(process.argv[2]);
await mkdir(dest, { recursive: true });
for (const name of [
  'gopeed-types',
  'gopeed-rest',
  'gopeed',
  'testing',
  'rspack-plugin',
  'create-gopeed-ext',
]) {
  execFileSync('pnpm', ['--dir', `packages/${name}`, 'pack', '--pack-destination', dest], {
    stdio: 'inherit',
  });
}
