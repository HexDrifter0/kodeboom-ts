import { describe, expect, it } from 'vitest';
import h from '../public/_headers?raw';

const blocks = h.split(/\n(?=\/)/);
const main = blocks.find((b) => b.startsWith('/*'))!;
const worker = blocks.find((b) => b.startsWith('/exec-worker.js'))!;

describe('_headers', () => {
  it('main CSP is strict, no unsafe', () => {
    const csp = main.match(/Content-Security-Policy: (.+)/)![1];
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("worker-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain('unsafe');
  });
  it('only the sandbox worker gets unsafe-eval, and no network', () => {
    expect(worker).toContain('! Content-Security-Policy');
    const csp = worker.match(/^  Content-Security-Policy: (.+)/m)![1];
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("connect-src 'none'");
    expect(csp).not.toContain('unsafe-inline');
  });
  it('core security headers', () => {
    for (const k of ['Strict-Transport-Security', 'X-Content-Type-Options', 'Referrer-Policy', 'Permissions-Policy', 'X-Frame-Options']) expect(main).toContain(k);
  });
  it('the compiler worker gets no eval at all and no network', () => {
    const b = blocks.find((x) => x.startsWith('/ts-worker.js'))!;
    const csp = b.match(/^  Content-Security-Policy: (.+)/m)![1];
    expect(csp).not.toContain('unsafe');
    expect(csp).toContain("connect-src 'none'");
  });
});
