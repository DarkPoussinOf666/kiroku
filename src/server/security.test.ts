import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BoundedTtlCache } from './cache.ts';
import { isPrivateIp, isSafeExternalUrl } from './security.ts';

describe('isPrivateIp', () => {
  it('blocks private, loopback, link-local, CGNAT, multicast, and reserved IPv4 addresses', () => {
    const blocked = [
      '0.0.0.0',
      '0.1.2.3',
      '10.0.0.1',
      '100.64.0.1',
      '100.127.255.254',
      '127.0.0.1',
      '169.254.169.254',
      '172.16.0.1',
      '172.31.255.255',
      '192.0.0.1',
      '192.168.1.42',
      '198.18.0.1',
      '224.0.0.1',
      '240.0.0.1',
    ];
    for (const ip of blocked) {
      assert.equal(isPrivateIp(ip), true, `Expected ${ip} to be blocked`);
    }
  });

  it('allows public IPv4 addresses', () => {
    const allowed = ['1.1.1.1', '8.8.8.8', '172.15.255.255', '172.32.0.1', '100.63.255.255'];
    for (const ip of allowed) {
      assert.equal(isPrivateIp(ip), false, `Expected ${ip} to be allowed`);
    }
  });

  it('blocks private, loopback, unspecified, and IPv4-mapped IPv6 addresses', () => {
    const blocked = [
      '::',
      '::1',
      'fc00::1',
      'fd12:3456:789a::1',
      'fe80::1',
      'ff02::1',
      '::ffff:127.0.0.1',
      '::ffff:10.0.0.5',
      '::ffff:7f00:1',
    ];
    for (const ip of blocked) {
      assert.equal(isPrivateIp(ip), true, `Expected ${ip} to be blocked`);
    }
    assert.equal(isPrivateIp('2606:4700:4700::1111'), false);
  });
});

describe('isSafeExternalUrl', () => {
  it('blocks unsafe schemes, credentials, localhost, internal hosts, and private IPs', () => {
    const blocked = [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
      'https://user:pass@example.com/img.png',
      'http://localhost/secret',
      'http://sub.localhost/secret',
      'http://service.internal/meta',
      'http://printer.local/img.png',
      'http://127.0.0.1:8080/a',
      'http://172.16.0.1/a',
      'http://0.0.0.0/a',
      'http://[::1]/a',
      'http://[fc00::1]/a',
      'http://[::ffff:127.0.0.1]/a',
    ];
    for (const url of blocked) {
      assert.equal(isSafeExternalUrl(url), false, `Expected ${url} to be blocked`);
    }
  });

  it('allows valid public http and https URLs', () => {
    assert.equal(isSafeExternalUrl('https://covers.openlibrary.org/b/id/123-L.jpg'), true);
    assert.equal(isSafeExternalUrl('http://example.com/image.png'), true);
  });
});

describe('BoundedTtlCache', () => {
  it('stores and retrieves entries before TTL expires', () => {
    const cache = new BoundedTtlCache<string>(5, 500);
    cache.set('k1', 'v1');
    assert.equal(cache.get('k1'), 'v1');
    assert.equal(cache.get('missing'), undefined);
    assert.equal(cache.size, 1);
  });

  it('evicts the oldest entry when maxEntries is reached', () => {
    const cache = new BoundedTtlCache<number>(2, 5000);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    assert.equal(cache.size, 2);
    assert.equal(cache.get('a'), undefined);
    assert.equal(cache.get('b'), 2);
    assert.equal(cache.get('c'), 3);
  });

  it('evicts expired entries on read', async () => {
    const cache = new BoundedTtlCache<string>(5, 25);
    cache.set('short', 'val');
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(cache.get('short'), undefined);
    assert.equal(cache.size, 0);
  });
});
