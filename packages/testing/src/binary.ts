import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { access, link, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';

const releases = 'https://github.com/GopeedLab/gopeed/releases';
const pending = new Map<string, Promise<string>>();
async function get(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`Gopeed release request failed (${response.status}): ${url}`);
  return response;
}

export async function latestVersion(): Promise<string> {
  const release = await (await get('https://api.github.com/repos/GopeedLab/gopeed/releases/latest')).json();
  return release.tag_name;
}

export function releaseBinary(
  version: string,
  cacheDir: string = join(homedir(), '.cache', 'gopeed', 'testing'),
): Promise<string> {
  if (!/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version))
    throw new Error('Specify an exact Gopeed release tag such as v2.0.1');
  const platforms: Partial<Record<NodeJS.Platform, string>> = {
    win32: 'windows',
    darwin: 'macos',
    linux: 'linux',
  };
  const os = platforms[process.platform];
  const arch = process.arch === 'x64' ? 'amd64' : process.arch;
  if (!os || !['arm64', 'amd64'].includes(arch))
    throw new Error(`Unsupported CLI platform: ${process.platform}/${arch}`);
  const directory = join(cacheDir, version, `${os}-${arch}`);
  const name = os === 'windows' ? 'gopeed.exe' : 'gopeed';
  const target = join(directory, name);
  const existing = pending.get(target);
  if (existing) return existing;
  const job = install().finally(() => pending.delete(target));
  pending.set(target, job);
  return job;

  async function install() {
    try {
      await access(target, constants.X_OK);
      return target;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    const folder = `gopeed-cli-${version}-${os}-${arch}`;
    const archive = `${folder}.zip`;
    const base = `${releases}/download/${version}`;
    const checksums = await (await get(`${base}/gopeed-cli-checksums.txt`)).text();
    const checksum = checksums
      .split(/\r?\n/)
      .map((line) => line.trim().split(/\s+\*?/))
      .find(([, file]) => file === archive)?.[0];
    if (!checksum || !/^[a-f0-9]{64}$/i.test(checksum)) throw new Error(`Missing SHA-256 for ${archive}`);
    const bytes = Buffer.from(await (await get(`${base}/${archive}`)).arrayBuffer());
    if (createHash('sha256').update(bytes).digest('hex') !== checksum.toLowerCase())
      throw new Error(`SHA-256 mismatch: ${archive}`);
    const entryPath = `${folder}/${name}`;
    const contents = unzipSync(bytes, { filter: (entry) => entry.name === entryPath })[entryPath];
    if (!contents?.length) throw new Error(`Missing ${entryPath} in ${archive}`);
    await mkdir(directory, { recursive: true });
    const staging = await mkdtemp(join(directory, '.install-'));
    try {
      const file = join(staging, name);
      await writeFile(file, contents, { mode: 0o755 });
      // Publish a complete verified executable atomically across processes.
      try {
        await link(file, target);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      }
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
    return target;
  }
}
