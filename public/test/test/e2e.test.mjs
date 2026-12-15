import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const FAKE_ZSIGN = path.join(ROOT, 'test', 'fake-zsign.sh');

function buildMinimalIpa(appName = 'SampleApp', bundleId = 'com.example.sample', version = '1.0') {
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>${appName}</string>
  <key>CFBundleDisplayName</key><string>${appName}</string>
  <key>CFBundleIdentifier</key><string>${bundleId}</string>
  <key>CFBundleShortVersionString</key><string>${version}</string>
  <key>CFBundleExecutable</key><string>${appName}</string>
</dict>
</plist>`;

  const entries = [
    { name: `Payload/${appName}.app/`, data: Buffer.alloc(0) },
    { name: `Payload/${appName}.app/Info.plist`, data: Buffer.from(plist, 'utf8') },
    { name: `Payload/${appName}.app/${appName}`, data: Buffer.from('\xcf\xfa\xed\xfe\x0c\x00\x00\x01', 'binary') },
  ];

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const raw = entry.data;
    const comp = entry.name.endsWith('/') ? raw : deflateRawSync(raw);
    const method = entry.name.endsWith('/') ? 0 : 8;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(0, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);

    localParts.push(local, nameBuf, comp);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(0, 16);
    central.writeUInt32LE(comp.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);

    centralParts.push(central, nameBuf);
    offset += local.length + nameBuf.length + comp.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

function buildMachODylib() {
  // 64-bit Mach-O magic (0xfeedfacf) + padding
  const buf = Buffer.alloc(64, 0);
  buf.writeUInt32BE(0xfeedfacf, 0);
  return buf;
}

function request(baseUrl, method, reqPath, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(reqPath, baseUrl);
    const payload = body === null ? null : Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    const req = http.request(
      u,
      {
        method,
        headers: {
          ...(payload ? { 'Content-Length': String(payload.length) } : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks);
          let json = null;
          try {
            json = JSON.parse(raw.toString('utf8'));
          } catch {
            json = null;
          }
          resolve({ status: res.statusCode, headers: res.headers, text: raw.toString('utf8'), json });
        });
      },
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

test('signing flow with optional dylib validation, i18n, and qr assets', async (t) => {
  const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'ipa-signer-e2e-'));
  const dataDir = path.join(tmpRoot, 'data');
  const port = 18080 + Math.floor(Math.random() * 1000);
  const baseUrl = `http://127.0.0.1:${port}`;

  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      DATA_DIR: dataDir,
      ZSIGN_BIN: FAKE_ZSIGN,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  t.after(async () => {
    child.kill('SIGTERM');
    await once(child, 'exit').catch(() => {});
    await rm(tmpRoot, { recursive: true, force: true });
  });

  // Wait for /healthz
  for (let i = 0; i < 40; i++) {
    try {
      const h = await request(baseUrl, 'GET', '/healthz');
      if (h.status === 200) break;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  // Static i18n and qr modules are served cleanly
  const i18nRes = await request(baseUrl, 'GET', '/i18n.js');
  assert.equal(i18nRes.status, 200);
  assert.match(i18nRes.text, /TRANSLATIONS/);

  const qrRes = await request(baseUrl, 'GET', '/qr.js');
  assert.equal(qrRes.status, 200);
  assert.match(qrRes.text, /renderQrSvg/);

  // Create session
  const sessRes = await request(baseUrl, 'POST', '/api/session', {}, { 'Content-Type': 'application/json' });
  assert.equal(sessRes.status, 200);
  const sessionId = sessRes.json.session;
  assert.match(sessionId, /^[a-f0-9]{32}$/);

  // Reject non-Mach-O dylib
  const badDylibRes = await request(
    baseUrl,
    'PUT',
    `/api/session/${sessionId}/dylib`,
    Buffer.from('not a mach-o binary'),
    { 'Content-Type': 'application/octet-stream' },
  );
  assert.equal(badDylibRes.status, 400);

  // Upload valid dylib, IPA, P12, and profile
  const dylibUpload = await request(
    baseUrl,
    'PUT',
    `/api/session/${sessionId}/dylib`,
    buildMachODylib(),
    { 'Content-Type': 'application/octet-stream' },
  );
  assert.equal(dylibUpload.status, 200);

  const ipaUpload = await request(
    baseUrl,
    'PUT',
    `/api/session/${sessionId}/ipa`,
    buildMinimalIpa('DemoApp', 'com.example.demo', '2.1'),
    { 'Content-Type': 'application/octet-stream' },
  );
  assert.equal(ipaUpload.status, 200);

  const p12Upload = await request(
    baseUrl,
    'PUT',
    `/api/session/${sessionId}/p12`,
    Buffer.from([0x30, 0x02, 0x01, 0x00]),
    { 'Content-Type': 'application/octet-stream' },
  );
  assert.equal(p12Upload.status, 200);

  const profUpload = await request(
    baseUrl,
    'PUT',
    `/api/session/${sessionId}/profile`,
    Buffer.from([0x30, 0x02, 0x01, 0x00]),
    { 'Content-Type': 'application/octet-stream' },
  );
  assert.equal(profUpload.status, 200);

  // Sign app
  const signRes = await request(
    baseUrl,
    'POST',
    '/api/sign',
    { session: sessionId, password: 'secret' },
    { 'Content-Type': 'application/json' },
  );
  assert.equal(signRes.status, 200);
  assert.equal(signRes.json.dylibInjected, true);
  assert.match(signRes.json.installUrl, /^itms-services:\/\/\?action=download-manifest&url=/);
  assert.ok(signRes.json.downloadUrl.includes(`/d/${signRes.json.id}/`));

  // Verify manifest & download endpoints
  const manifestRes = await request(baseUrl, 'GET', `/m/${signRes.json.id}.plist`);
  assert.equal(manifestRes.status, 200);
  assert.match(manifestRes.text, /com\.example\.demo/);

  const dlRes = await request(baseUrl, 'GET', new URL(signRes.json.downloadUrl).pathname);
  assert.equal(dlRes.status, 200);
});
