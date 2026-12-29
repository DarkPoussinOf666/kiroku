import dns from 'node:dns/promises';
import net from 'node:net';

export class SecurityError extends Error {
  readonly code: 'SSRF_BLOCKED' | 'INVALID_URL' | 'PAYLOAD_TOO_LARGE' | 'TOO_MANY_REDIRECTS';

  constructor(
    code: 'SSRF_BLOCKED' | 'INVALID_URL' | 'PAYLOAD_TOO_LARGE' | 'TOO_MANY_REDIRECTS',
    message: string
  ) {
    super(message);
    this.name = 'SecurityError';
    this.code = code;
  }
}

function parseIpv4(ip: string): number[] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return nums;
}

function isPrivateIpv4Parts(parts: number[]): boolean {
  const [a, b, c] = parts;
  // 0.0.0.0/8 (unspecified / current network)
  if (a === 0) return true;
  // 10.0.0.0/8 (RFC1918)
  if (a === 10) return true;
  // 100.64.0.0/10 (CGNAT)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 (loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (RFC1918)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.0.0.0/24 (IETF protocol assignments)
  if (a === 192 && b === 0 && c === 0) return true;
  // 192.168.0.0/16 (RFC1918)
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 (benchmarking)
  if (a === 198 && (b === 18 || b === 19)) return true;
  // 224.0.0.0/4 (multicast) & 240.0.0.0/4 (reserved/broadcast)
  if (a >= 224) return true;
  return false;
}

function expandIpv6(raw: string): number[] | null {
  const withoutZone = raw.split('%')[0].toLowerCase();
  // Check trailing IPv4 dotted-quad (e.g. ::ffff:127.0.0.1)
  let ipv6Part = withoutZone;
  let ipv4Tail: number[] | null = null;

  const lastColon = withoutZone.lastIndexOf(':');
  if (lastColon !== -1 && withoutZone.includes('.')) {
    const tailStr = withoutZone.slice(lastColon + 1);
    ipv4Tail = parseIpv4(tailStr);
    if (!ipv4Tail) return null;
    const high = ((ipv4Tail[0] << 8) | ipv4Tail[1]).toString(16);
    const low = ((ipv4Tail[2] << 8) | ipv4Tail[3]).toString(16);
    ipv6Part = `${withoutZone.slice(0, lastColon)}:${high}:${low}`;
  }

  const halves = ipv6Part.split('::');
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(':').filter(Boolean) : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':').filter(Boolean) : [];

  const missing = 8 - (left.length + right.length);
  if (halves.length === 2 ? missing < 0 : left.length !== 8) return null;

  const groups = [
    ...left,
    ...(halves.length === 2 ? new Array<string>(missing).fill('0') : []),
    ...right,
  ];

  const nums = groups.map((g) => {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return NaN;
    return parseInt(g, 16);
  });

  if (nums.length !== 8 || nums.some((n) => Number.isNaN(n))) return null;
  return nums;
}

export function isPrivateIp(rawIp: string): boolean {
  const trimmed = rawIp.trim().replace(/^\[|\]$/g, '');
  const version = net.isIP(trimmed);
  if (version === 4) {
    const parts = parseIpv4(trimmed);
    return parts ? isPrivateIpv4Parts(parts) : true;
  }

  if (version === 6) {
    const groups = expandIpv6(trimmed);
    if (!groups) return true;

    const allZeroPrefix =
      groups[0] === 0 &&
      groups[1] === 0 &&
      groups[2] === 0 &&
      groups[3] === 0 &&
      groups[4] === 0;

    // :: (unspecified) and ::1 (loopback)
    if (allZeroPrefix && groups[5] === 0 && groups[6] === 0 && (groups[7] === 0 || groups[7] === 1)) {
      return true;
    }

    // IPv4-mapped IPv6 ::ffff:a.b.c.d / ::ffff:xxxx:yyyy
    if (allZeroPrefix && groups[5] === 0xffff) {
      const ipv4Parts = [
        (groups[6] >> 8) & 0xff,
        groups[6] & 0xff,
        (groups[7] >> 8) & 0xff,
        groups[7] & 0xff,
      ];
      return isPrivateIpv4Parts(ipv4Parts);
    }

    // fc00::/7 (unique local addresses)
    if ((groups[0] & 0xfe00) === 0xfc00) return true;
    // fe80::/10 (link-local)
    if ((groups[0] & 0xffc0) === 0xfe80) return true;
    // ff00::/8 (multicast)
    if ((groups[0] & 0xff00) === 0xff00) return true;

    return false;
  }

  return false;
}

export function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;

    const rawHost = parsed.hostname.toLowerCase();
    const host = rawHost.replace(/^\[|\]$/g, '');
    if (!host) return false;

    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }

    if (net.isIP(host) !== 0 && isPrivateIp(host)) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export async function assertSafeResolvedUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new SecurityError('INVALID_URL', 'URL invalide.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new SecurityError('INVALID_URL', 'Protocole URL non autorisé.');
  }

  if (!isSafeExternalUrl(parsed.toString())) {
    throw new SecurityError('SSRF_BLOCKED', 'Hôte externe interdit.');
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) === 0) {
    let addresses: Array<{ address: string }>;
    try {
      addresses = await dns.lookup(host, { all: true });
    } catch {
      throw new SecurityError('SSRF_BLOCKED', "Impossible de résoudre l'hôte distant.");
    }

    if (addresses.length === 0 || addresses.some((entry) => isPrivateIp(entry.address))) {
      throw new SecurityError('SSRF_BLOCKED', 'Adresse IP cible interdite.');
    }
  }

  return parsed;
}

async function readResponseBufferWithLimit(response: Response, maxBytes: number): Promise<Buffer> {
  const contentLengthHeader = response.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      await response.body?.cancel().catch(() => {});
      throw new SecurityError('PAYLOAD_TOO_LARGE', 'Réponse distante trop volumineuse.');
    }
  }

  if (!response.body) {
    const ab = await response.arrayBuffer();
    if (ab.byteLength > maxBytes) {
      throw new SecurityError('PAYLOAD_TOO_LARGE', 'Réponse distante trop volumineuse.');
    }
    return Buffer.from(ab);
  }

  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new SecurityError('PAYLOAD_TOO_LARGE', 'Réponse distante trop volumineuse.');
        }
        chunks.push(Buffer.from(value));
      }
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks, totalBytes);
}

export interface SafeFetchOptions {
  maxRedirects?: number;
  maxBytes?: number;
  timeoutMs?: number;
}

export async function safeFetchWithRedirectGuard(
  rawUrl: string,
  init: RequestInit = {},
  opts: SafeFetchOptions = {}
): Promise<{ response: Response; buffer: Buffer }> {
  const maxRedirects = opts.maxRedirects ?? 3;
  const maxBytes = opts.maxBytes ?? 8 * 1024 * 1024;
  const timeoutMs = opts.timeoutMs ?? 8000;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let currentUrl = rawUrl;
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const safeUrl = await assertSafeResolvedUrl(currentUrl);
      const response = await fetch(safeUrl.toString(), {
        ...init,
        redirect: 'manual',
        signal: controller.signal,
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        await response.body?.cancel().catch(() => {});
        if (!location) {
          throw new SecurityError('INVALID_URL', 'Redirection sans destination.');
        }
        if (hop === maxRedirects) {
          throw new SecurityError('TOO_MANY_REDIRECTS', 'Trop de redirections HTTP.');
        }
        currentUrl = new URL(location, safeUrl).toString();
        continue;
      }

      const buffer = await readResponseBufferWithLimit(response, maxBytes);
      return { response, buffer };
    }

    throw new SecurityError('TOO_MANY_REDIRECTS', 'Trop de redirections HTTP.');
  } finally {
    clearTimeout(timer);
  }
}
