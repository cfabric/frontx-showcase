/**
 * RestMockPlugin - REST-specific mock plugin
 *
 * Intercepts REST requests and returns mock data via short-circuit.
 * Protocol-specific replacement for generic MockPlugin.
 *
 * This MFE carries its own copy: an MFE imports no shell code.
 */


// @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
import {
  RestPluginWithConfig,
  type RestRequestContext,
  type RestShortCircuitResponse,
  type JsonValue,
  type JsonCompatible,
  MOCK_PLUGIN,
} from '@gears-frontx/react';
// @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

// @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
/** A mock response factory: request body in, response data out. */
type MockResponseFactory<TRequest = JsonValue, TResponse = JsonValue> = (
  requestData?: TRequest,
) => TResponse;
// @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

// @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
/** Distinct unmatched requests warned about before warnings stop, so the dedupe set stays bounded */
const MAX_WARNED_UNMATCHED = 50;
/** Number of mock map keys listed in the unmatched-request warning */
const MAX_KEYS_SHOWN = 5;
// @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

/**
 * REST Mock Configuration
 */
// @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
export interface RestMockConfig {
  /**
   * Optional mock response map: 'METHOD /path' -> response factory
   * If not provided, plugin will use mock maps registered on the protocol instance
   */
  mockMap?: Readonly<Record<string, MockResponseFactory<JsonValue, JsonCompatible>>>;
  /** Simulated network delay in ms */
  delay?: number;
}
// @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

/**
 * RestMockPlugin Implementation
 *
 * Intercepts REST requests and returns mock data via short-circuit.
 * Supports exact matches and URL patterns with :params.
 *
 * @example
 * ```typescript
 * const mockPlugin = new RestMockPlugin({
 *   mockMap: {
 *     'GET /users': () => [{ id: '1', name: 'John' }],
 *     'GET /users/:id': () => ({ id: '1', name: 'John' }),
 *     'POST /users': (body) => ({ id: '2', ...body }),
 *   },
 *   delay: 100,
 * });
 *
 * // Register globally
 * apiRegistry.plugins.add(RestProtocol, mockPlugin);
 *
 * // Or per-instance
 * restProtocol.plugins.add(mockPlugin);
 * ```
 */
// @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
export class RestMockPlugin extends RestPluginWithConfig<RestMockConfig> {
  /** Mock plugin marker - identifies this as a mock plugin for framework management */
  static readonly [MOCK_PLUGIN] = true;
  /** Current mock map (can be updated via setMockMap) */
  private currentMockMap?: Readonly<Record<string, MockResponseFactory<JsonValue, JsonCompatible>>>;
  /** Query-free `METHOD url` pairs already warned about as unmatched, capped at MAX_WARNED_UNMATCHED */
  private readonly warnedUnmatched = new Set<string>();
  // @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

  // @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
  constructor(config: RestMockConfig = {}) {
    super(config);
    this.currentMockMap = config.mockMap;
  }
  // @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

  /**
   * Update mock map dynamically.
   */
  // @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
  setMockMap(mockMap: Readonly<Record<string, MockResponseFactory<JsonValue, JsonCompatible>>>): void {
    this.currentMockMap = mockMap;
    // A request that warned under the old map may match the new one, so let it warn again.
    this.warnedUnmatched.clear();
  }
  // @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

  /**
   * Intercept REST request and return mock if available.
   * Returns RestShortCircuitResponse to skip HTTP request.
   */
  // @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
  async onRequest(
    context: RestRequestContext
  ): Promise<RestRequestContext | RestShortCircuitResponse> {
    const mockFactory = this.findMockFactory(context.method, context.url);

    if (mockFactory) {
      // Simulate network delay
      if (this.config.delay && this.config.delay > 0) {
        await this.simulateDelay();
      }
      // @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

      // @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
      // Get mock data from factory
      const mockData = mockFactory(context.body as JsonValue);

      // Return REST short-circuit response (skips HTTP request)
      return {
        shortCircuit: {
          status: 200,
          headers: { 'x-frontx-short-circuit': 'true' },
          data: mockData,
        },
      };
    }
    // @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

    // @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
    // No mock found, pass through: a project may mock only part of its
    // endpoints. Warn once per method and URL, since a key that misses the
    // request the service really sends otherwise fails with no signal.
    this.warnUnmatched(context.method, context.url);
    return context;
  }
// @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

  /**
   * Find a mock factory for the given method and URL.
   */
  // @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
  private findMockFactory(
    method: string,
    url: string
  ): MockResponseFactory<unknown, unknown> | undefined {
    const mockKey = `${method.toUpperCase()} ${url}`;

    // Use config mockMap
    const mockMap = this.currentMockMap ?? {};

    // Try exact match first
    const exactMatch = mockMap[mockKey];
    if (exactMatch) {
      return exactMatch as MockResponseFactory<unknown, unknown>;
    }
    // @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

    // @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
    // Try pattern matching (:param replacement)
    for (const [key, factory] of Object.entries(mockMap)) {
      const [keyMethod, keyUrl] = key.split(' ', 2);

      if (
        keyMethod.toUpperCase() === method.toUpperCase() &&
        this.matchUrlPattern(keyUrl, url)
      ) {
        return factory as MockResponseFactory<unknown, unknown>;
      }
    }

    return undefined;
  }
// @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

  /**
   * Warn, once per method and query-free URL and for at most MAX_WARNED_UNMATCHED
   * distinct requests, that no mock key matches a request.
   */
  // @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
  private warnUnmatched(method: string, url: string): void {
    if (this.warnedUnmatched.size >= MAX_WARNED_UNMATCHED) return;
    const request = `${method.toUpperCase()} ${url.split(/[?#]/, 1)[0]}`;
    if (this.warnedUnmatched.has(request)) return;
    this.warnedUnmatched.add(request);
    const keys = Object.keys(this.currentMockMap ?? {});
    const shown = keys.slice(0, MAX_KEYS_SHOWN).join(', ');
    const more = keys.length > MAX_KEYS_SHOWN ? ` (and ${keys.length - MAX_KEYS_SHOWN} more)` : '';
    console.warn(
      `[RestMockPlugin] Mock mode is on and no mock matches ${request}; the request passes through to the network. ` +
        `Write mock keys as "<METHOD> <full path including baseURL>". ` +
        `Known keys: ${keys.length > 0 ? shown + more : 'none'}.`
    );
  }
  // @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

  /**
   * Match URL against pattern with :params.
   */
  // @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
  private matchUrlPattern(pattern: string, url: string): boolean {
    if (!pattern.includes(':')) {
      return pattern === url;
    }
    // @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

    // @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
    // Convert pattern to regex
    const regexPattern = pattern
      .split('/')
      .map((segment) => {
        if (segment.startsWith(':')) {
          return '[^/]+'; // Match any segment
        }
        return segment;
      })
      .join('/');

    const regex = new RegExp(`^${regexPattern}$`);
    return regex.test(url);
  }
  // @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

  /**
   * Simulate network delay.
   */
  // @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
  private simulateDelay(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, this.config.delay ?? 0));
  }
  // @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

  /**
   * Cleanup plugin resources.
   */
// @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
  destroy(): void {
    // Nothing to cleanup
  }
// @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
}
