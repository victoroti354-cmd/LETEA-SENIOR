import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveRateLimitAddress } from './client-ip.ts';

test('uses the Vercel-provided address and ignores client-controlled forwarding headers', () => {
  const headers = new Headers({
    'x-vercel-forwarded-for': '203.0.113.18',
    'x-forwarded-for': '198.51.100.44',
    'x-real-ip': '192.0.2.71',
  });

  assert.equal(resolveRateLimitAddress(headers, true), '203.0.113.18');
});

test('uses a shared fail-closed bucket when the trusted address is missing or invalid', () => {
  assert.equal(resolveRateLimitAddress(new Headers(), true), 'unknown');
  assert.equal(resolveRateLimitAddress(new Headers({
    'x-vercel-forwarded-for': 'not-an-ip',
    'x-forwarded-for': '203.0.113.18',
  }), true), 'unknown');
  assert.equal(resolveRateLimitAddress(new Headers({
    'x-vercel-forwarded-for': '203.0.113.18, 198.51.100.44',
  }), true), 'unknown');
});

test('does not trust forwarding headers outside a verified Vercel ingress', () => {
  assert.equal(resolveRateLimitAddress(new Headers({
    'x-forwarded-for': '203.0.113.18',
    'x-real-ip': '203.0.113.18',
  }), false), 'unknown');
});

test('canonicalizes valid IPv6 addresses before creating a rate-limit bucket', () => {
  assert.equal(resolveRateLimitAddress(new Headers({
    'x-vercel-forwarded-for': '2001:0db8:0:0:0:0:0:1',
  }), true), '2001:db8::1');
});