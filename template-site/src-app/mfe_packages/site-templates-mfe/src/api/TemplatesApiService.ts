/**
 * The templates screen's data service, in template-mfe's API service form: a REST protocol with the package's mock plugin, which answers from the generated outline the package bundles.
 */
// @cpt-begin:cpt-template-site-algo-data-services-construct-service:p1:inst-create-protocols
import { BaseApiService, RestEndpointProtocol, RestProtocol } from '@gears-frontx/react';
import { RestMockPlugin } from './RestMockPlugin';
import { templatesMockMap } from './mocks';
import type { GetCatalogueResponse } from './types';
// @cpt-end:cpt-template-site-algo-data-services-construct-service:p1:inst-create-protocols

// @cpt-algo:cpt-template-site-algo-data-services-construct-service:p1
// @cpt-flow:cpt-template-site-flow-data-services-answer-query:p1
// @cpt-dod:cpt-template-site-dod-data-services-services:p1
// @cpt-begin:cpt-template-site-algo-data-services-construct-service:p1:inst-create-protocols
export class TemplatesApiService extends BaseApiService {
  constructor() {
    const restProtocol = new RestProtocol({ timeout: 30000 });
    const restEndpoints = new RestEndpointProtocol(restProtocol);
    // @cpt-end:cpt-template-site-algo-data-services-construct-service:p1:inst-create-protocols

    // @cpt-begin:cpt-template-site-algo-data-services-construct-service:p1:inst-set-base-url
    super({ baseURL: '/api/site-templates' }, restProtocol, restEndpoints);
    // @cpt-end:cpt-template-site-algo-data-services-construct-service:p1:inst-set-base-url

    // @cpt-begin:cpt-template-site-algo-data-services-construct-service:p1:inst-register-mock-plugin
    // Declared here, switched on by the `mock()` plugin in init.ts.
    this.registerPlugin(restProtocol, new RestMockPlugin({ mockMap: templatesMockMap, delay: 0 }));
  }
// @cpt-end:cpt-template-site-algo-data-services-construct-service:p1:inst-register-mock-plugin

  // @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-query-endpoint
  readonly getCatalogue = this.protocol(RestEndpointProtocol).query<GetCatalogueResponse>('/catalogue');
}
// @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-query-endpoint
