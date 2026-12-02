// The pure parts of the screen mount gate: the route list read off the build's registry (the aggregate) and the verdict over one screen's record, both without a browser.
import { describe, expect, it } from 'vitest';
import { routeVerdict, screenRoutesFromAggregate } from './mount-check.mjs';

const SCREEN_DOMAIN = { id: 'domain.screen', route: 'screen' };

describe('screenRoutesFromAggregate', () => {
  it('names one route per screen extension of the screen domain, its token read off the declared route', () => {
    const aggregate = [
      {
        manifest: { id: 'manifest.a' },
        extensions: [
          { id: 'ext.a', domain: 'domain.screen', route: '/a' },
          { id: 'ext.b', domain: 'domain.screen', route: 'b' },
        ],
      },
      {
        manifest: { id: 'manifest.b' },
        extensions: [{ id: 'ext.c', domain: 'domain.other', route: '/c' }],
      },
    ];
    expect(screenRoutesFromAggregate(aggregate, SCREEN_DOMAIN)).toEqual([
      { token: 'a', id: 'ext.a', route: '/?screen=a' },
      { token: 'b', id: 'ext.b', route: '/?screen=b' },
    ]);
  });

  it('keeps the unlisted screens: every extension of the domain gets its route, whatever the site links', () => {
    const aggregate = [
      { extensions: [{ id: 'ext.listed', domain: 'domain.screen', route: '/listed' }] },
      { extensions: [{ id: 'ext.unlisted', domain: 'domain.screen', route: '/unlisted' }] },
    ];
    expect(screenRoutesFromAggregate(aggregate, SCREEN_DOMAIN).map((screen) => screen.route)).toEqual([
      '/?screen=listed',
      '/?screen=unlisted',
    ]);
  });

  it('skips an extension without a route or an id, and an aggregate that is not a list', () => {
    expect(screenRoutesFromAggregate([{ extensions: [{ domain: 'domain.screen' }, { id: 'ext.a', domain: 'domain.screen', route: '/a' }] }], SCREEN_DOMAIN)).toEqual([
      { token: 'a', id: 'ext.a', route: '/?screen=a' },
    ]);
    expect(screenRoutesFromAggregate('not a list', SCREEN_DOMAIN)).toEqual([]);
  });
});

describe('routeVerdict', () => {
  it('accepts a screen that rendered, with nothing to report', () => {
    expect(routeVerdict({ rendered: true, failureTextShown: false, pageErrors: [], failedRequests: [] })).toEqual({ ok: true, reasons: [] });
  });

  it('fails a record that carries a page error, naming it', () => {
    const verdict = routeVerdict({ rendered: true, failureTextShown: false, pageErrors: ['SyntaxError: The requested module does not provide an export named \'isAndroid\''], failedRequests: [] });
    expect(verdict.ok).toBe(false);
    expect(verdict.reasons).toEqual(["page error: SyntaxError: The requested module does not provide an export named 'isAndroid'"]);
  });

  it('fails a screen that never rendered and one the shell shows its failure text for', () => {
    expect(routeVerdict({ rendered: false, failureTextShown: false, pageErrors: [], failedRequests: [] }).reasons).toEqual(['the screen never rendered content']);
    expect(routeVerdict({ rendered: true, failureTextShown: true, pageErrors: [], failedRequests: [] }).reasons).toEqual(['the shell shows its load-failure text']);
  });

  it('fails a route whose requests failed, and gathers every reason', () => {
    const verdict = routeVerdict({ rendered: false, failureTextShown: true, pageErrors: ['an exception'], failedRequests: ['HTTP 404 https://example.test/mfe/a/assets/x.js'] });
    expect(verdict.ok).toBe(false);
    expect(verdict.reasons).toEqual([
      'the screen never rendered content',
      'the shell shows its load-failure text',
      'page error: an exception',
      'failed request: HTTP 404 https://example.test/mfe/a/assets/x.js',
    ]);
  });
});
