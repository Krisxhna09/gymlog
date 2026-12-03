import net from 'node:net';
import type { IncomingMessage } from 'node:http';

export interface CidrRange {
  family: 4 | 6;
  network: bigint;
  mask: bigint;
}

/**
 * Normalizes IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1 -> 127.0.0.1)
 * and strips zone indexes (e.g. fe80::1%eth0 -> fe80::1).
 */
export function normalizeIp(raw: string): string | null {
  let candidate = raw.trim();
  if (!candidate) return null;

  // Strip surrounding brackets from "[2001:db8::1]" or "[2001:db8::1]:8080"
  if (candidate.startsWith('[')) {
    const closeBracket = candidate.indexOf(']');
    if (closeBracket <= 1) return null;
    candidate = candidate.slice(1, closeBracket);
  } else {
    // Strip optional port from IPv4:port (e.g. 203.0.113.5:54321)
    const firstColon = candidate.indexOf(':');
    const lastColon = candidate.lastIndexOf(':');
    if (firstColon !== -1 && firstColon === lastColon) {
      const maybeHost = candidate.slice(0, firstColon);
      const maybePort = candidate.slice(firstColon + 1);
      if (net.isIPv4(maybeHost) && /^\d{1,5}$/.test(maybePort)) {
        candidate = maybeHost;
      }
    }
  }

  // Strip IPv6 zone ID if present
  const zoneIdx = candidate.indexOf('%');
  if (zoneIdx !== -1) {
    candidate = candidate.slice(0, zoneIdx);
  }

  const version = net.isIP(candidate);
  if (version === 0) return null;

  // Unwrap IPv4-mapped IPv6 (::ffff:a.b.c.d or ::ffff:xxxx:yyyy)
  if (version === 6) {
    const lower = candidate.toLowerCase();
    if (lower.startsWith('::ffff:')) {
      const tail = lower.slice(7);
      if (net.isIPv4(tail)) {
        return tail;
      }
    }
    const big = ipv6ToBigInt(lower);
    if (big !== null) {
      // Check ::ffff:0:0/96 range
      const v4MappedPrefix = 0xffff00000000n;
      if ((big >> 32n) === 0xffffn && big >= v4MappedPrefix) {
        const v4Int = Number(big & 0xffffffffn);
        return [
          (v4Int >>> 24) & 0xff,
          (v4Int >>> 16) & 0xff,
          (v4Int >>> 8) & 0xff,
          v4Int & 0xff,
        ].join('.');
      }
    }
    return lower;
  }

  return candidate;
}

function ipv4ToBigInt(ip: string): bigint | null {
  if (!net.isIPv4(ip)) return null;
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return null;
  }
  return (
    (BigInt(parts[0]!) << 24n) |
    (BigInt(parts[1]!) << 16n) |
    (BigInt(parts[2]!) << 8n) |
    BigInt(parts[3]!)
  );
}

function ipv6ToBigInt(ip: string): bigint | null {
  if (!net.isIPv6(ip)) return null;
  let working = ip.toLowerCase();

  // Convert trailing IPv4 embedded notation if present
  const lastColon = working.lastIndexOf(':');
  if (lastColon !== -1 && working.slice(lastColon + 1).includes('.')) {
    const v4Part = ipv4ToBigInt(working.slice(lastColon + 1));
    if (v4Part === null) return null;
    const hi = ((v4Part >> 16n) & 0xffffn).toString(16);
    const lo = (v4Part & 0xffffn).toString(16);
    working = `${working.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const halves = working.split('::');
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(':').filter(Boolean) : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':').filter(Boolean) : [];

  const totalExplicit = left.length + right.length;
  if (halves.length === 1 && totalExplicit !== 8) return null;
  if (halves.length === 2 && totalExplicit >= 8) return null;

  const missingZeros = halves.length === 2 ? 8 - totalExplicit : 0;
  const hextets = [...left, ...Array(missingZeros).fill('0'), ...right];
  if (hextets.length !== 8) return null;

  let acc = 0n;
  for (const hex of hextets) {
    if (!/^[0-9a-f]{1,4}$/.test(hex)) return null;
    acc = (acc << 16n) | BigInt(Number.parseInt(hex, 16));
  }
  return acc;
}

function makeMask(bits: number, prefixLen: number): bigint {
  if (prefixLen === 0) return 0n;
  const shift = BigInt(bits - prefixLen);
  return (((1n << BigInt(prefixLen)) - 1n) << shift);
}

export function parseTrustedProxyEntries(entries: string[]): CidrRange[] {
  const ranges: CidrRange[] = [];

  const pushEntry = (item: string) => {
    const trimmed = item.trim().toLowerCase();
    if (!trimmed || trimmed === 'none') return;
    if (trimmed === 'loopback') {
      pushEntry('127.0.0.0/8');
      pushEntry('::1/128');
      return;
    }

    const slashIdx = trimmed.indexOf('/');
    const rawIp = slashIdx === -1 ? trimmed : trimmed.slice(0, slashIdx);
    const norm = normalizeIp(rawIp);
    if (!norm) {
      throw new Error(`Invalid TRUSTED_PROXIES entry: ${item}`);
    }

    const family = net.isIP(norm);
    if (family !== 4 && family !== 6) {
      throw new Error(`Invalid TRUSTED_PROXIES IP family: ${item}`);
    }

    const maxBits = family === 4 ? 32 : 128;
    const prefixLen =
      slashIdx === -1 ? maxBits : Number.parseInt(trimmed.slice(slashIdx + 1), 10);
    if (!Number.isInteger(prefixLen) || prefixLen < 0 || prefixLen > maxBits) {
      throw new Error(`Invalid TRUSTED_PROXIES CIDR prefix: ${item}`);
    }

    const ipInt = family === 4 ? ipv4ToBigInt(norm) : ipv6ToBigInt(norm);
    if (ipInt === null) {
      throw new Error(`Invalid TRUSTED_PROXIES IP: ${item}`);
    }

    const mask = makeMask(maxBits, prefixLen);
    ranges.push({
      family,
      network: ipInt & mask,
      mask,
    });
  };

  for (const entry of entries) {
    pushEntry(entry);
  }
  return ranges;
}

export function isIpInRanges(ip: string, ranges: CidrRange[]): boolean {
  if (ranges.length === 0) return false;
  const family = net.isIP(ip);
  if (family !== 4 && family !== 6) return false;
  const ipInt = family === 4 ? ipv4ToBigInt(ip) : ipv6ToBigInt(ip);
  if (ipInt === null) return false;

  return ranges.some((r) => r.family === family && (ipInt & r.mask) === r.network);
}

/**
 * Safely determines the client IP address.
 * - Ignores X-Forwarded-For completely unless the immediate TCP peer is in `trustedRanges`.
 * - Walks X-Forwarded-For from right to left, skipping trusted proxy hops, and selects
 *   the rightmost untrusted valid IP to prevent leftmost header spoofing.
 */
export function resolveClientIp(req: IncomingMessage, trustedRanges: CidrRange[]): string {
  const peerRaw = req.socket?.remoteAddress ?? '';
  const peerIp = normalizeIp(peerRaw) ?? '0.0.0.0';

  if (!isIpInRanges(peerIp, trustedRanges)) {
    return peerIp;
  }

  const xffHeader = req.headers['x-forwarded-for'];
  if (!xffHeader) {
    return peerIp;
  }

  const rawList = Array.isArray(xffHeader) ? xffHeader.join(',') : xffHeader;
  const parts = rawList
    .split(',')
    .map((segment) => segment.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return peerIp;
  }

  // Walk right-to-left (closest proxy first)
  let lastValidTrusted: string | null = null;
  for (let i = parts.length - 1; i >= 0; i--) {
    const hopIp = normalizeIp(parts[i]!);
    if (!hopIp) {
      // Malformed hop encountered before finding an untrusted IP -> reject spoofed chain
      return lastValidTrusted ?? peerIp;
    }
    if (isIpInRanges(hopIp, trustedRanges)) {
      lastValidTrusted = hopIp;
      continue;
    }
    return hopIp;
  }

  // All forwarded hops were inside trusted ranges
  return lastValidTrusted ?? peerIp;
}

/**
 * Safely checks whether the request used HTTPS (directly or via a trusted proxy's X-Forwarded-Proto).
 */
export function isRequestSecure(req: IncomingMessage, trustedRanges: CidrRange[]): boolean {
  const socket = req.socket as { encrypted?: boolean } | undefined;
  if (socket?.encrypted) return true;

  const peerRaw = req.socket?.remoteAddress ?? '';
  const peerIp = normalizeIp(peerRaw);
  if (peerIp && isIpInRanges(peerIp, trustedRanges)) {
    const protoHeader = req.headers['x-forwarded-proto'];
    if (typeof protoHeader === 'string') {
      const firstProto = protoHeader.split(',')[0]?.trim().toLowerCase();
      return firstProto === 'https';
    }
  }
  return false;
}
