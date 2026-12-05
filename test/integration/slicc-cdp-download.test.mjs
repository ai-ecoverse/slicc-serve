import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { root } from './helpers.mjs';
import { assetName } from './slicc-cdp.mjs';

const RUNS = 8;

function release(bytes) {
  const asset = assetName('playwright-cli');
  const sums = `${createHash('sha256').update(bytes).digest('hex')}  ${asset}\n`;
  const held = [];
  const server = createServer((req, res) => {
    if (req.url === '/SHA256SUMS') return res.end(sums);
    if (req.url !== `/${asset}`) return res.writeHead(404).end();
    held.push(res);
    if (held.length === RUNS) for (const r of held) r.end(bytes);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () =>
      resolve({ url: `http://127.0.0.1:${server.address().port}`, asset, server, held })
    );
  });
}

function download(url, dir) {
  const script = `import { tool } from ${JSON.stringify(pathToFileURL(join(root, 'test/integration/slicc-cdp.mjs')).href)};
process.stdout.write(await tool('playwright-cli', { release: ${JSON.stringify(url)}, dir: ${JSON.stringify(dir)} }));`;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script]);
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d;
    });
    child.stderr.on('data', (d) => {
      stderr += d;
    });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

test('concurrent downloads into an empty cache each write their own file and leave one tool (#79)', async () => {
  const bytes = randomBytes(32 * 1024 * 1024);
  const { url, asset, server, held } = await release(bytes);
  const dir = join(mkdtempSync(join(tmpdir(), 'scserve-cdp-')), 'cache');
  try {
    const runs = await Promise.all(Array.from({ length: RUNS }, () => download(url, dir)));
    assert.equal(held.length, RUNS);
    for (const run of runs) {
      assert.equal(run.code, 0, run.stderr);
      assert.equal(run.stdout, join(dir, asset));
    }
    assert.deepEqual(readdirSync(dir), [asset]);
    assert.ok(readFileSync(join(dir, asset)).equals(bytes));
    if (process.platform !== 'win32') assert.equal(statSync(join(dir, asset)).mode & 0o777, 0o755);
  } finally {
    server.close();
    rmSync(join(dir, '..'), { recursive: true, force: true });
  }
});
