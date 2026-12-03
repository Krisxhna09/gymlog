import zlib from 'node:zlib';
import { promisify } from 'node:util';
import type { Request, Response, NextFunction } from 'express';

const brotliCompressAsync = promisify(zlib.brotliCompress);
const gzipCompressAsync = promisify(zlib.gzip);
const gunzipAsync = promisify(zlib.gunzip);
const brotliDecompressAsync = promisify(zlib.brotliDecompress);
const inflateAsync = promisify(zlib.inflate);

const COMPRESSIBLE_CONTENT_TYPES = [
  'application/json',
  'application/javascript',
  'application/manifest+json',
  'text/html',
  'text/css',
  'text/plain',
  'text/javascript',
  'image/svg+xml',
];

const SUPPORTED_REQUEST_ENCODINGS = new Set(['', 'identity', 'gzip', 'br', 'deflate']);

export interface BodyCompressionLimits {
  maxCompressedBodyBytes: number;
  maxDecompressedBodyBytes: number;
}

function parseAcceptEncoding(header: string | undefined): 'br' | 'gzip' | null {
  if (!header) return null;
  let brQ = 0;
  let gzipQ = 0;

  for (const part of header.split(',')) {
    const segments = part.trim().toLowerCase().split(';');
    const encoding = segments[0]?.trim();
    if (!encoding) continue;

    let q = 1.0;
    for (let i = 1; i < segments.length; i++) {
      const param = segments[i]?.trim();
      if (param?.startsWith('q=')) {
        const parsed = Number.parseFloat(param.slice(2));
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
          q = parsed;
        }
      }
    }

    if (encoding === 'br') brQ = q;
    else if (encoding === 'gzip') gzipQ = q;
    else if (encoding === '*' && brQ === 0 && gzipQ === 0) {
      brQ = q;
      gzipQ = q;
    }
  }

  if (brQ === 0 && gzipQ === 0) return null;
  return brQ >= gzipQ ? 'br' : 'gzip';
}

function isCompressibleMime(contentTypeHeader: unknown): boolean {
  if (typeof contentTypeHeader !== 'string') return false;
  const mime = contentTypeHeader.split(';')[0]?.trim().toLowerCase() ?? '';
  return COMPRESSIBLE_CONTENT_TYPES.some((allowed) => mime === allowed);
}

function appendVaryAcceptEncoding(res: Response): void {
  const current = res.getHeader('Vary');
  if (!current) {
    res.setHeader('Vary', 'Accept-Encoding');
    return;
  }
  const existing = (Array.isArray(current) ? current.join(',') : String(current))
    .split(',')
    .map((v) => v.trim().toLowerCase());
  if (!existing.includes('accept-encoding')) {
    res.setHeader('Vary', `${String(current)}, Accept-Encoding`);
  }
}

/**
 * Compresses eligible responses using Brotli (preferred) or gzip when supported by Accept-Encoding.
 */
export function responseCompression(minBytes = 128) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const preferred = parseAcceptEncoding(req.headers['accept-encoding']);
    if (!preferred || req.method === 'HEAD') {
      next();
      return;
    }

    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    const origWriteHead = res.writeHead.bind(res);

    let bypass = false;
    const chunks: Buffer[] = [];
    let bufferedBytes = 0;
    const MAX_BUFFER_FOR_COMPRESSION = 8 * 1024 * 1024;
    let deferredStatusCode: number | null = null;
    let deferredStatusMessage: string | undefined;

    const restoreMethods = () => {
      res.writeHead = origWriteHead;
      res.write = origWrite;
      res.end = origEnd;
    };

    const flushBypass = () => {
      bypass = true;
      restoreMethods();
      if (deferredStatusCode !== null && !res.headersSent) {
        if (deferredStatusMessage !== undefined) {
          origWriteHead(deferredStatusCode, deferredStatusMessage);
        } else {
          origWriteHead(deferredStatusCode);
        }
        deferredStatusCode = null;
      }
      for (const chunk of chunks) {
        origWrite(chunk);
      }
      chunks.length = 0;
    };

    const normalizeChunk = (chunk: unknown, encoding?: BufferEncoding): Buffer | null => {
      if (chunk === undefined || chunk === null) return null;
      if (Buffer.isBuffer(chunk)) return chunk;
      if (chunk instanceof Uint8Array) return Buffer.from(chunk);
      if (typeof chunk === 'string') return Buffer.from(chunk, encoding ?? 'utf8');
      return Buffer.from(String(chunk));
    };

    res.writeHead = ((
      statusCode: number,
      statusMessageOrHeaders?: string | Record<string, unknown>,
      maybeHeaders?: Record<string, unknown>
    ): Response => {
      if (bypass || res.headersSent) {
        return origWriteHead(statusCode, statusMessageOrHeaders as never, maybeHeaders as never);
      }

      let headersObj: Record<string, unknown> | undefined;
      let statusMsg: string | undefined;
      if (typeof statusMessageOrHeaders === 'string') {
        statusMsg = statusMessageOrHeaders;
        headersObj = maybeHeaders;
      } else if (statusMessageOrHeaders && typeof statusMessageOrHeaders === 'object') {
        headersObj = statusMessageOrHeaders;
      }

      if (headersObj) {
        for (const [key, val] of Object.entries(headersObj)) {
          if (val !== undefined) {
            res.setHeader(key, val as string | number | readonly string[]);
          }
        }
      }

      deferredStatusCode = statusCode;
      deferredStatusMessage = statusMsg;
      res.statusCode = statusCode;

      if (
        statusCode === 204 ||
        statusCode === 304 ||
        res.getHeader('Content-Encoding') ||
        !isCompressibleMime(res.getHeader('Content-Type'))
      ) {
        flushBypass();
      }
      return res;
    }) as typeof res.writeHead;

    res.write = ((
      chunk: unknown,
      encodingOrCb?: BufferEncoding | ((error: Error | null | undefined) => void),
      cb?: (error: Error | null | undefined) => void
    ): boolean => {
      const encoding = typeof encodingOrCb === 'string' ? encodingOrCb : undefined;
      const callback = typeof encodingOrCb === 'function' ? encodingOrCb : cb;

      if (bypass) {
        return origWrite(chunk as never, encoding as never, callback as never);
      }

      if (
        res.statusCode === 204 ||
        res.statusCode === 304 ||
        res.getHeader('Content-Encoding') ||
        !isCompressibleMime(res.getHeader('Content-Type'))
      ) {
        flushBypass();
        return origWrite(chunk as never, encoding as never, callback as never);
      }

      const buf = normalizeChunk(chunk, encoding);
      if (buf) {
        bufferedBytes += buf.length;
        if (bufferedBytes > MAX_BUFFER_FOR_COMPRESSION) {
          flushBypass();
          return origWrite(buf as never, callback as never);
        }
        chunks.push(buf);
      }

      if (callback) callback(null);
      return true;
    }) as typeof res.write;

    res.end = ((
      chunkOrCb?: unknown,
      encodingOrCb?: BufferEncoding | (() => void),
      cb?: () => void
    ): Response => {
      const hasChunk = typeof chunkOrCb !== 'function' && chunkOrCb !== undefined;
      const encoding = typeof encodingOrCb === 'string' ? encodingOrCb : undefined;
      const callback =
        typeof chunkOrCb === 'function'
          ? (chunkOrCb as () => void)
          : typeof encodingOrCb === 'function'
            ? encodingOrCb
            : cb;

      if (bypass) {
        return origEnd(chunkOrCb as never, encoding as never, callback as never);
      }

      const tail = hasChunk ? normalizeChunk(chunkOrCb, encoding) : null;
      if (tail) {
        bufferedBytes += tail.length;
        chunks.push(tail);
      }

      const rawBuffer = chunks.length === 1 ? chunks[0]! : Buffer.concat(chunks);
      chunks.length = 0;

      if (
        res.statusCode === 204 ||
        res.statusCode === 304 ||
        res.getHeader('Content-Encoding') ||
        !isCompressibleMime(res.getHeader('Content-Type')) ||
        rawBuffer.length < minBytes
      ) {
        restoreMethods();
        if (deferredStatusCode !== null && !res.headersSent) {
          if (deferredStatusMessage !== undefined) {
            origWriteHead(deferredStatusCode, deferredStatusMessage);
          } else {
            origWriteHead(deferredStatusCode);
          }
          deferredStatusCode = null;
        }
        return origEnd(rawBuffer, callback);
      }

      const compressPromise =
        preferred === 'br'
          ? brotliCompressAsync(rawBuffer, {
              params: {
                [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
              },
            })
          : gzipCompressAsync(rawBuffer, { level: 6 });

      compressPromise
        .then((compressed) => {
          if (res.writableEnded) return;
          restoreMethods();
          appendVaryAcceptEncoding(res);
          res.setHeader('Content-Encoding', preferred);
          res.setHeader('Content-Length', String(compressed.length));
          if (deferredStatusCode !== null && !res.headersSent) {
            if (deferredStatusMessage !== undefined) {
              origWriteHead(deferredStatusCode, deferredStatusMessage);
            } else {
              origWriteHead(deferredStatusCode);
            }
            deferredStatusCode = null;
          }
          origEnd(compressed, callback);
        })
        .catch(() => {
          if (res.writableEnded) return;
          restoreMethods();
          if (deferredStatusCode !== null && !res.headersSent) {
            if (deferredStatusMessage !== undefined) {
              origWriteHead(deferredStatusCode, deferredStatusMessage);
            } else {
              origWriteHead(deferredStatusCode);
            }
            deferredStatusCode = null;
          }
          origEnd(rawBuffer, callback);
        });

      return res;
    }) as typeof res.end;

    next();
  };
}

/**
 * Checks recursively that parsed JSON contains no prototype-pollution keys.
 */
function hasDangerousKeys(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(hasDangerousKeys);
  }
  if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        return true;
      }
      if (hasDangerousKeys((value as Record<string, unknown>)[key])) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Reads and optionally decompresses (gzip, br, deflate) JSON request bodies while enforcing
 * strict byte caps on BOTH compressed wire payload and decompressed output (zip-bomb protection).
 */
export function compressedJsonBodyParser(limits: BodyCompressionLimits) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      req.body = {};
      next();
      return;
    }

    const rawEncoding = (req.headers['content-encoding'] ?? '').trim().toLowerCase();
    if (!SUPPORTED_REQUEST_ENCODINGS.has(rawEncoding)) {
      res.status(415).json({
        error: `Unsupported Content-Encoding: ${rawEncoding}. Supported encodings: identity, gzip, br, deflate.`,
        code: 'UNSUPPORTED_CONTENT_ENCODING',
      });
      return;
    }

    const isCompressed = rawEncoding === 'gzip' || rawEncoding === 'br' || rawEncoding === 'deflate';
    const rawLimit = isCompressed ? limits.maxCompressedBodyBytes : limits.maxDecompressedBodyBytes;
    const decompressedLimit = limits.maxDecompressedBodyBytes;

    const declaredLengthRaw = req.headers['content-length'];
    if (declaredLengthRaw !== undefined) {
      const declaredLength = Number.parseInt(declaredLengthRaw, 10);
      if (Number.isFinite(declaredLength) && declaredLength > rawLimit) {
        res.status(413).json({
          error: isCompressed
            ? `Compressed request body exceeds limit of ${rawLimit} bytes.`
            : `Request body exceeds limit of ${rawLimit} bytes.`,
          code: isCompressed ? 'COMPRESSED_BODY_TOO_LARGE' : 'REQUEST_BODY_TOO_LARGE',
        });
        return;
      }
    }

    let settled = false;
    let rawBytes = 0;
    const rawChunks: Buffer[] = [];

    const cleanupReq = () => {
      req.off('data', onReqData);
      req.off('end', onReqEnd);
      req.off('error', onReqError);
      req.pause();
    };

    const fail = (status: number, code: string, message: string) => {
      if (settled) return;
      settled = true;
      cleanupReq();
      res.status(status).json({ error: message, code });
    };

    const finishWithBuffer = (buf: Buffer) => {
      if (settled) return;
      settled = true;
      cleanupReq();

      if (buf.length === 0) {
        req.body = {};
        next();
        return;
      }

      const contentType = (req.headers['content-type'] ?? '').toLowerCase();
      if (!contentType.includes('application/json') && !contentType.includes('+json')) {
        res.status(415).json({
          error: 'Content-Type must be application/json.',
          code: 'UNSUPPORTED_MEDIA_TYPE',
        });
        return;
      }

      try {
        const parsed: unknown = JSON.parse(buf.toString('utf8'));
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          res.status(400).json({
            error: 'JSON request body must be an object.',
            code: 'INVALID_JSON',
          });
          return;
        }
        if (hasDangerousKeys(parsed)) {
          res.status(400).json({
            error: 'JSON payload contains forbidden property keys.',
            code: 'INVALID_JSON',
          });
          return;
        }
        req.body = parsed;
        next();
      } catch {
        res.status(400).json({
          error: 'Malformed JSON request body.',
          code: 'INVALID_JSON',
        });
      }
    };

    const onReqData = (chunk: Buffer) => {
      if (settled) return;
      rawBytes += chunk.length;
      if (rawBytes > rawLimit) {
        fail(
          413,
          isCompressed ? 'COMPRESSED_BODY_TOO_LARGE' : 'REQUEST_BODY_TOO_LARGE',
          isCompressed
            ? `Compressed request body exceeds limit of ${rawLimit} bytes.`
            : `Request body exceeds limit of ${rawLimit} bytes.`
        );
        return;
      }
      rawChunks.push(chunk);
    };

    const onReqEnd = async () => {
      if (settled) return;
      const rawBuffer = rawChunks.length === 1 ? rawChunks[0]! : Buffer.concat(rawChunks);
      rawChunks.length = 0;

      if (!isCompressed || rawBuffer.length === 0) {
        finishWithBuffer(rawBuffer);
        return;
      }

      // Enforce maxOutputLength natively in zlib so decompression bombs abort before allocating past limit.
      const decompressOpts = { maxOutputLength: decompressedLimit };
      try {
        const decompressed =
          rawEncoding === 'gzip'
            ? await gunzipAsync(rawBuffer, decompressOpts)
            : rawEncoding === 'br'
              ? await brotliDecompressAsync(rawBuffer, decompressOpts)
              : await inflateAsync(rawBuffer, decompressOpts);

        if (decompressed.length > decompressedLimit) {
          fail(
            413,
            'DECOMPRESSED_BODY_TOO_LARGE',
            `Decompressed request body exceeds limit of ${decompressedLimit} bytes.`
          );
          return;
        }
        finishWithBuffer(decompressed);
      } catch (err: unknown) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        if (code === 'ERR_BUFFER_TOO_LARGE') {
          fail(
            413,
            'DECOMPRESSED_BODY_TOO_LARGE',
            `Decompressed request body exceeds limit of ${decompressedLimit} bytes.`
          );
          return;
        }
        fail(400, 'INVALID_COMPRESSED_BODY', 'Request body is not a valid compressed payload.');
      }
    };

    const onReqError = () => {
      fail(400, 'REQUEST_STREAM_ERROR', 'Failed to read request body.');
    };

    req.on('data', onReqData);
    req.on('end', onReqEnd);
    req.on('error', onReqError);
  };
}
