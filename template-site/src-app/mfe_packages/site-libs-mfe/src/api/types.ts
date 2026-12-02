/** One FrontX package the site is built with. */
// @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
export interface Library {
  package: string;
  version: string;
  description: string;
  /** The package's source at the commit its version was published from. */
  sourceUrl: string;
  sourceCommit: string;
}
// @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

/** A workspace package that arrives with template-shell. */
// @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
export interface ShellPackage {
  package: string;
  version: string;
  description: string;
}
// @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle

/** The data the libs pages fill their texts from (`src/data/libraries.generated.json`): the library list, the shell's workspace packages and the variables the technical summaries use. */
// @cpt-begin:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
export interface GetLibrariesResponse {
  vars: Record<string, string>;
  libraries: Library[];
  shellPackages: ShellPackage[];
}
// @cpt-end:cpt-template-site-flow-data-services-answer-query:p1:inst-answer-from-bundle
