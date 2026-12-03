import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import zlib from 'node:zlib';
import type { IncomingMessage } from 'node:http';
import express from 'express';
import {
  hashPassword,
  isArgon2idHash,
  verifyPassword,
} from '../src/server/lib/password.ts';
import { parseTrustedProxyEntries, resolveClientIp } from '../src/server/lib/clientIp.ts';
import { createRateLimiter } from '../src/server/middleware/rateLimit.ts';
import {
  compressedJsonBodyParser,
  responseCompression,
} from '../src/server/middleware/compression.ts';
import { escapeHtml } from '../src/server/lib/escape.ts';
import { loadConfig } from '../src/server/config.ts';
import { buildMysqlSslOptions } from '../src/server/db/pool.ts';

function mockReq(remoteAddress: string, headers: Record<string, string | string[] | undefined>): IncomingMessage {
  return {
    socket: { remoteAddress },
    headers,
  } as unknown as IncomingMessage;
}

test('Argon2id hashes passwords in PHC format and rejects non-Argon2id hashes', async () => {
  const hash = await hashPassword('GymL0g!Secure2026');
  assert.equal(hash.startsWith('$argon2id$v=19$'), true);
  assert.equal(isArgon2idHash(hash), true);
  assert.equal(await verifyPassword(hash, 'GymL0g!Secure2026'), true);
  assert.equal(await verifyPassword(hash, 'WrongPassword1'), false);

  // Reject bcrypt / argon2i / plaintext
  assert.equal(await verifyPassword('$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ012', 'test'), false);
  assert.equal(await verifyPassword('$argon2i$v=19$m=65536,t=3,p=1$abc$def', 'test'), false);
  assert.equal(await verifyPassword('plaintext', 'plaintext'), false);
});

test('Trusted proxy IP resolution blocks X-Forwarded-For spoofing', () => {
  const noProxies = parseTrustedProxyEntries([]);
  assert.equal(
    resolveClientIp(mockReq('198.51.100.77', { 'x-forwarded-for': '1.2.3.4' }), noProxies),
    '198.51.100.77'
  );

  const trusted = parseTrustedProxyEntries(['loopback', '10.0.0.0/8']);
  // Spoofed leftmost IP injected by attacker before trusted reverse proxy:
  assert.equal(
    resolveClientIp(
      mockReq('::ffff:127.0.0.1', { 'x-forwarded-for': '9.9.9.9, 203.0.113.45, 10.20.30.40' }),
      trusted
    ),
    '203.0.113.45'
  );

  // Untrusted peer claiming XFF is ignored even when trusted proxies are configured
  assert.equal(
    resolveClientIp(
      mockReq('203.0.113.99', { 'x-forwarded-for': '198.51.100.5' }),
      trusted
    ),
    '203.0.113.99'
  );

  // Malformed XFF entry falls back safely
  assert.equal(
    resolveClientIp(
      mockReq('127.0.0.1', { 'x-forwarded-for': 'not-an-ip, 10.1.2.3' }),
      trusted
    ),
    '10.1.2.3'
  );
});

test('Rate limiter allows 10 requests per IP per minute and returns 429 + retry time on 11th', async () => {
  let fakeNow = 1_700_000_000_000;
  const limiter = createRateLimiter({
    maxRequests: 10,
    windowMs: 60_000,
    now: () => fakeNow,
  });

  const app = express();
  app.use((req, _res, next) => {
    req.clientIp = String(req.headers['x-test-ip'] || '192.0.2.10');
    next();
  });
  app.use('/api', limiter.middleware);
  app.get('/api/ping', (_req, res) => res.json({ ok: true }));

  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    for (let i = 1; i <= 10; i++) {
      const res = await fetch(`${baseUrl}/api/ping`, {
        headers: { 'x-test-ip': '198.51.100.22' },
      });
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('x-ratelimit-remaining'), String(10 - i));
    }

    const blocked = await fetch(`${baseUrl}/api/ping`, {
      headers: { 'x-test-ip': '198.51.100.22' },
    });
    assert.equal(blocked.status, 429);
    const retryHeader = Number(blocked.headers.get('retry-after'));
    assert.equal(retryHeader, 60);
    const body = (await blocked.json()) as { code: string; retryAfterSeconds: number; retryAt: string };
    assert.equal(body.code, 'RATE_LIMIT_EXCEEDED');
    assert.equal(body.retryAfterSeconds, 60);
    assert.ok(Date.parse(body.retryAt) > fakeNow);

    // Independent IP is unaffected
    const otherIp = await fetch(`${baseUrl}/api/ping`, {
      headers: { 'x-test-ip': '198.51.100.23' },
    });
    assert.equal(otherIp.status, 200);

    // Advance past 60s window
    fakeNow += 60_001;
    const afterWindow = await fetch(`${baseUrl}/api/ping`, {
      headers: { 'x-test-ip': '198.51.100.22' },
    });
    assert.equal(afterWindow.status, 200);
  } finally {
    limiter.stop();
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Compression handles Brotli/gzip responses and enforces compressed & decompressed request limits', async () => {
  const app = express();
  app.use(responseCompression(64));
  app.use(
    compressedJsonBodyParser({
      maxCompressedBodyBytes: 512,
      maxDecompressedBodyBytes: 2048,
    })
  );
  app.post('/echo', (req, res) => {
    res.json({
      received: req.body,
      padding: 'x'.repeat(200),
    });
  });

  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const addr = server.address() as { port: number };

    const rawHttpRequest = (
      headers: Record<string, string>,
      bodyBuf: Buffer
    ): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> =>
      new Promise((resolve, reject) => {
        const req = http.request(
          {
            hostname: '127.0.0.1',
            port: addr.port,
            path: '/echo',
            method: 'POST',
            headers: { ...headers, 'Content-Length': String(bodyBuf.length) },
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on('data', (c) => chunks.push(c));
            res.on('end', () =>
              resolve({
                status: res.statusCode ?? 0,
                headers: res.headers,
                body: Buffer.concat(chunks),
              })
            );
          }
        );
        req.on('error', reject);
        req.write(bodyBuf);
        req.end();
      });
    // 1. Brotli request + Brotli response
    const payload = Buffer.from(JSON.stringify({ lift: 'Squat', kg: 140 }));
    const brReqBody = zlib.brotliCompressSync(payload);
    const brRes = await rawHttpRequest(
      {
        'Content-Type': 'application/json',
        'Content-Encoding': 'br',
        'Accept-Encoding': 'gzip, br',
      },
      brReqBody
    );
    assert.equal(brRes.status, 200);
    assert.equal(brRes.headers['content-encoding'], 'br');
    assert.ok(String(brRes.headers.vary).toLowerCase().includes('accept-encoding'));
    const brParsed = JSON.parse(zlib.brotliDecompressSync(brRes.body).toString('utf8')) as {
      received: { lift: string; kg: number };
    };
    assert.equal(brParsed.received.lift, 'Squat');
    assert.equal(brParsed.received.kg, 140);

    // 2. Gzip request + gzip response
    const gzReqBody = zlib.gzipSync(payload);
    const gzRes = await rawHttpRequest(
      {
        'Content-Type': 'application/json',
        'Content-Encoding': 'gzip',
        'Accept-Encoding': 'gzip',
      },
      gzReqBody
    );
    assert.equal(gzRes.status, 200);
    assert.equal(gzRes.headers['content-encoding'], 'gzip');
    const gzParsed = JSON.parse(zlib.gunzipSync(gzRes.body).toString('utf8')) as {
      received: { kg: number };
    };
    assert.equal(gzParsed.received.kg, 140);

    // 3. Unsupported Content-Encoding rejected with 415
    const badEnc = await rawHttpRequest(
      {
        'Content-Type': 'application/json',
        'Content-Encoding': 'gzip, br',
      },
      gzReqBody
    );
    assert.equal(badEnc.status, 415);

    // 4. Zip-bomb protection: small compressed payload (< 512 bytes) expanding > 2048 bytes -> 413
    const bombJson = Buffer.from(JSON.stringify({ data: 'A'.repeat(10_000) }));
    const bombGz = zlib.gzipSync(bombJson);
    assert.ok(bombGz.length < 512, `Expected compressed bomb < 512 bytes, got ${bombGz.length}`);
    const bombRes = await rawHttpRequest(
      {
        'Content-Type': 'application/json',
        'Content-Encoding': 'gzip',
      },
      bombGz
    );
    assert.equal(bombRes.status, 413);
    const bombErr = JSON.parse(bombRes.body.toString('utf8')) as { code: string };
    assert.equal(bombErr.code, 'DECOMPRESSED_BODY_TOO_LARGE');

    // 4b. Brotli zip-bomb protection -> 413 DECOMPRESSED_BODY_TOO_LARGE
    const bombBr = zlib.brotliCompressSync(bombJson);
    assert.ok(bombBr.length < 512);
    const bombBrRes = await rawHttpRequest(
      {
        'Content-Type': 'application/json',
        'Content-Encoding': 'br',
      },
      bombBr
    );
    assert.equal(bombBrRes.status, 413);
    assert.equal(
      (JSON.parse(bombBrRes.body.toString('utf8')) as { code: string }).code,
      'DECOMPRESSED_BODY_TOO_LARGE'
    );

    // 4c. Corrupt compressed body -> 400 INVALID_COMPRESSED_BODY
    const corruptRes = await rawHttpRequest(
      {
        'Content-Type': 'application/json',
        'Content-Encoding': 'gzip',
      },
      Buffer.from('not-valid-gzip-bytes')
    );
    assert.equal(corruptRes.status, 400);
    assert.equal(
      (JSON.parse(corruptRes.body.toString('utf8')) as { code: string }).code,
      'INVALID_COMPRESSED_BODY'
    );

    // 5. Oversized compressed wire body (> 512 bytes) -> 413
    const randomLike = Buffer.from(
      JSON.stringify({
        noise: crypto.randomBytes(700).toString('base64'),
      })
    );
    const bigCompressed = zlib.gzipSync(randomLike);
    assert.ok(bigCompressed.length > 512);
    const bigRes = await rawHttpRequest(
      {
        'Content-Type': 'application/json',
        'Content-Encoding': 'gzip',
      },
      bigCompressed
    );
    assert.equal(bigRes.status, 413);
    const bigErr = JSON.parse(bigRes.body.toString('utf8')) as { code: string };
    assert.equal(bigErr.code, 'COMPRESSED_BODY_TOO_LARGE');
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('escapeHtml neutralizes XSS vectors cleanly', () => {
  const escaped = escapeHtml(`<script>alert("xss")</script>'&/`);
  assert.equal(
    escaped,
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;&#x2F;script&gt;&#39;&amp;&#x2F;'
  );
});

test('loadConfig and buildMysqlSslOptions support inline MYSQL_CA_CERT with escaped newlines', () => {
  const cfg = loadConfig({
    MYSQL_SSL: 'false',
    MYSQL_CA_CERT: '-----BEGIN CERTIFICATE-----\\nABC123\\n-----END CERTIFICATE-----',
  });
  assert.equal(cfg.mysql.ssl, true);
  assert.equal(
    cfg.mysql.caCert,
    '-----BEGIN CERTIFICATE-----\nABC123\n-----END CERTIFICATE-----'
  );
  const sslOpts = buildMysqlSslOptions(cfg.mysql);
  assert.deepEqual(sslOpts, {
    rejectUnauthorized: true,
    ca: '-----BEGIN CERTIFICATE-----\nABC123\n-----END CERTIFICATE-----',
  });

  const plainCfg = loadConfig({ MYSQL_SSL: 'false' });
  assert.equal(buildMysqlSslOptions(plainCfg.mysql), undefined);
});
