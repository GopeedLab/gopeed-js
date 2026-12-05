import { readFile, writeFile } from 'node:fs/promises';

const release = await fetch('https://api.github.com/repos/GopeedLab/gopeed/releases/latest');
if (!release.ok) throw new Error('Cannot select stable Gopeed release: ' + release.status);
const { tag_name: tag, assets } = await release.json();
if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error('Expected a stable Gopeed tag: ' + tag);
const expected = ['gopeed-cli-checksums.txt'];
for (const os of ['linux', 'darwin', 'windows'])
  for (const arch of ['amd64', 'arm64']) expected.push(`gopeed-cli-${tag}-${os}-${arch}.zip`);
const names = new Set(assets.map((asset) => asset.name));
for (const name of expected) if (!names.has(name)) throw new Error(`Release ${tag} is missing ${name}`);
const file = new URL('../packages/testing/package.json', import.meta.url);
const pkg = JSON.parse(await readFile(file, 'utf8'));
pkg.hostVersion = tag;
await writeFile(file, JSON.stringify(pkg, null, 2) + '\n');
console.log('Pinned Gopeed ' + tag);
