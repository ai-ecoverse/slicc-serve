import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { join } from 'node:path';
import { root } from './helpers.mjs';

export const SLICC_CDP = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  .devDependencies['@ai-ecoverse/slicc-cdp'];
export const CHROME = '158.0.8127.36';
const RELEASE = `https://github.com/ai-ecoverse/slicc-cdp/releases/download/v${SLICC_CDP}`;
const platform = { darwin: 'darwin', linux: 'linux', win32: 'windows' }[process.platform];
const arch = { x64: 'amd64', arm64: 'arm64' }[process.arch];
const exe = process.platform === 'win32' ? '.exe' : '';
const cache = join(root, 'node_modules', '.cache');

export const assetName = (name) => `${name}-${platform}-${arch}${exe}`;

async function download(url, { timeout, attempts }, read) {
  const failures = [];
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const signal = AbortSignal.timeout(timeout);
    try {
      const res = await fetch(url, { signal });
      if (res.status !== 200) {
        await res.body?.cancel();
        throw new Error(`HTTP ${res.status}`);
      }
      return await read(res.body);
    } catch (e) {
      failures.push(
        `attempt ${attempt}/${attempts} ${signal.aborted ? `timed out after ${timeout} ms` : `failed: ${e.message}`}`
      );
    }
  }
  throw new Error(`could not download ${url}: ${failures.join('; ')}`);
}

async function text(body) {
  return new TextDecoder().decode(Buffer.concat(await Array.fromAsync(body)));
}

export async function tool(
  name,
  {
    release = RELEASE,
    dir = join(cache, `slicc-cdp-${SLICC_CDP}`),
    timeout = 50_000,
    attempts = 3,
  } = {}
) {
  const asset = assetName(name);
  const file = join(dir, asset);
  if (existsSync(file)) return file;
  mkdirSync(dir, { recursive: true });
  const limits = { timeout, attempts };
  const sums = await download(`${release}/SHA256SUMS`, limits, text);
  const want = sums
    .split('\n')
    .map((l) => l.trim().split(/\s+/))
    .find(([, n]) => n === asset)?.[0];
  assert.ok(want, `${asset} is not in slicc-cdp ${SLICC_CDP}'s SHA256SUMS`);
  const [part, got] = await download(`${release}/${asset}`, limits, async (body) => {
    const part = `${file}.${process.pid}.${randomUUID()}.part`;
    const hash = createHash('sha256');
    let out;
    try {
      out = await open(part, 'wx', 0o755);
      for await (const chunk of body) {
        hash.update(chunk);
        await out.write(chunk);
      }
      await out.close();
      return [part, hash.digest('hex')];
    } catch (e) {
      await out?.close().catch(() => {});
      rmSync(part, { force: true });
      throw e;
    }
  });
  if (got !== want) rmSync(part, { force: true });
  assert.equal(got, want, `${asset} checksum`);
  try {
    chmodSync(part, 0o755);
    renameSync(part, file);
  } catch (e) {
    rmSync(part, { force: true });
    if (!existsSync(file)) throw e;
  }
  return file;
}

export function run(bin, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      cwd,
      env: {
        PATH: process.env.PATH,
        HOME: cwd,
        USERPROFILE: cwd,
        XDG_CONFIG_HOME: join(cwd, 'config'),
        APPDATA: join(cwd, 'config'),
        LOCALAPPDATA: join(cwd, 'config'),
        SystemRoot: process.env.SystemRoot ?? '',
      },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d;
    });
    child.stderr.on('data', (d) => {
      stderr += d;
    });
    const timer = setTimeout(() => child.kill(), 60_000);
    child.on('error', reject);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}
