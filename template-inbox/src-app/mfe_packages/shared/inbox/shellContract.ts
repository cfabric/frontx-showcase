/**
 * Shell contract ids the inbox screen packages use, declared here.
 *
 * A screen package is an independent unit: it never imports shell code. The
 * values below are the shell's published ids, written out so every package
 * that bundles this shared folder builds and tests without the shell source.
 */

/** Screen domain instance id. */
// @cpt-begin:cpt-template-inbox-algo-cross-screen-navigation-screen-domain:p1:inst-compare-domain
export const FRONTX_SCREEN_DOMAIN = 'gts.frontx.mfes.ext.domain.v1~frontx.screensets.layout.screen.v1';
// @cpt-end:cpt-template-inbox-algo-cross-screen-navigation-screen-domain:p1:inst-compare-domain

/** Theme shared property type id. */
// @cpt-begin:cpt-template-inbox-flow-screen-frame-mount:p1:inst-read-host-properties
export const FRONTX_SHARED_PROPERTY_THEME = 'gts.frontx.mfes.comm.shared_property.v1~frontx.mfes.comm.theme.v1~';

/** Language shared property type id. */
export const FRONTX_SHARED_PROPERTY_LANGUAGE = 'gts.frontx.mfes.comm.shared_property.v1~frontx.mfes.comm.language.v1~';
// @cpt-end:cpt-template-inbox-flow-screen-frame-mount:p1:inst-read-host-properties
