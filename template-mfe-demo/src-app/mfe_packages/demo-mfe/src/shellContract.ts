/**
 * Shell contract ids and schemas this MFE uses, declared here.
 *
 * An MFE is an independent unit: it never imports shell code. The values
 * below mirror the site shell's ids, schemas and screen domain (site/src/gts),
 * written out so the MFE builds and tests without the shell source, as
 * template-mfe's demo-mfe does. The screen extension schema is the site's:
 * it carries the optional `presentation.group` naming a nav group instance.
 */

import type { JSONSchema } from '@gears-frontx/gts-plugin';
import type { ExtensionDomain } from '@gears-frontx/react/mfe';

/** Screen domain instance id. */
// @cpt-begin:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-screen-domain
export const FRONTX_SCREEN_DOMAIN = 'gts.frontx.mfes.ext.domain.v1~frontx.screensets.layout.screen.v1';
// @cpt-end:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-screen-domain

/** MfeEntryMF schema type id (Module Federation variant). */
// @cpt-begin:cpt-template-mfe-demo-algo-widgets-nested-domain-nested-app:p1:inst-build-app
export const FRONTX_MFE_ENTRY_MF = 'gts.frontx.mfes.mfe.entry.v1~frontx.mfes.mfe.entry_mf.v1~';
// @cpt-end:cpt-template-mfe-demo-algo-widgets-nested-domain-nested-app:p1:inst-build-app

/** Screen extension type id (the derived type of the screen domain's extensions). */
// @cpt-begin:cpt-template-mfe-demo-algo-package-declarations-mirror-identifiers:p1:inst-screen-ids
export const FRONTX_SCREEN_EXTENSION_TYPE = 'gts.frontx.mfes.ext.extension.v1~frontx.screensets.layout.screen.v1~';
// @cpt-end:cpt-template-mfe-demo-algo-package-declarations-mirror-identifiers:p1:inst-screen-ids

/** Theme and language shared property type ids, read live through the bridge. */
// @cpt-begin:cpt-template-mfe-demo-flow-mfe-mechanics-demo-explore-isolation:p1:inst-read-shared
export const FRONTX_SHARED_PROPERTY_THEME = 'gts.frontx.mfes.comm.shared_property.v1~frontx.mfes.comm.theme.v1~';

export const FRONTX_SHARED_PROPERTY_LANGUAGE = 'gts.frontx.mfes.comm.shared_property.v1~frontx.mfes.comm.language.v1~';
// @cpt-end:cpt-template-mfe-demo-flow-mfe-mechanics-demo-explore-isolation:p1:inst-read-shared

// @cpt-begin:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-shell-schemas
export const themeSchema = {
  "$id": "gts://gts.frontx.mfes.comm.shared_property.v1~frontx.mfes.comm.theme.v1~",
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "allOf": [
    {
      "$ref": "gts://gts.frontx.mfes.comm.shared_property.v1~"
    }
  ],
  "properties": {
    "value": {
      "type": "string",
      "minLength": 1
    }
  }
} as JSONSchema;

// @cpt-end:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-shell-schemas

// @cpt-begin:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-shell-schemas
export const languageCodeSchema = {
  "$id": "gts://gts.frontx.i18n.lang.code.v1~",
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "string",
  "enum": [
    "en",
    "es",
    "fr",
    "de",
    "it",
    "pt",
    "nl",
    "ru",
    "pl",
    "uk",
    "cs",
    "ar",
    "he",
    "fa",
    "ur",
    "tr",
    "zh",
    "zh-TW",
    "ja",
    "ko",
    "vi",
    "th",
    "id",
    "hi",
    "bn",
    "sv",
    "da",
    "no",
    "fi",
    "el",
    "ro",
    "hu",
    "ms",
    "tl",
    "ta",
    "sw"
  ]
} as JSONSchema;

// @cpt-end:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-shell-schemas

// @cpt-begin:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-shell-schemas
export const languageSchema = {
  "$id": "gts://gts.frontx.mfes.comm.shared_property.v1~frontx.mfes.comm.language.v1~",
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "allOf": [
    {
      "$ref": "gts://gts.frontx.mfes.comm.shared_property.v1~"
    }
  ],
  "properties": {
    "value": {
      "$ref": "gts://gts.frontx.i18n.lang.code.v1~"
    }
  }
} as JSONSchema;

// @cpt-end:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-shell-schemas

// @cpt-begin:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-shell-schemas
export const extensionScreenSchema = {
  "$id": "gts://gts.frontx.mfes.ext.extension.v1~frontx.screensets.layout.screen.v1~",
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$comment": "Screen Extension Schema (Derived). A derived Extension type for the screen domain that adds presentation metadata for navigation menu integration.",
  "allOf": [
    {
      "$ref": "gts://gts.frontx.mfes.ext.extension.v1~"
    }
  ],
// @cpt-end:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-shell-schemas

// @cpt-begin:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-shell-schemas
  "properties": {
    "presentation": {
      "type": "object",
      "properties": {
        "label": {
          "type": "string",
          "$comment": "Display label for the extension in host UI (e.g., nav menu item text)"
        },
        "icon": {
          "type": "string",
          "$comment": "Icon identifier for the extension in host UI (e.g., Iconify icon name with prefix)"
        },
        "order": {
          "type": "number",
          "$comment": "Sort order for the extension in host UI lists (lower = higher priority)"
        },
        "group": {
          "type": "string",
          "x-gts-instance-ref": "gts.frontx.screensets.layout.nav_group.v1~*",
          "pattern": "^gts\\.frontx\\.screensets\\.layout\\.nav_group\\.v1~.+",
          "$comment": "Optional navigation group: the id of a nav group instance the host defines"
        }
      },
      "required": [
        "label"
      ],
      "$comment": "Presentation metadata for screen domain extensions. Drives nav menu auto-population."
    }
  },
  "required": [
    "presentation",
    "route"
  ]
} as JSONSchema;

// @cpt-end:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-shell-schemas

// @cpt-begin:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-shell-schemas
export const navGroupSchema = {
  "$id": "gts://gts.frontx.screensets.layout.nav_group.v1~",
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$comment": "Navigation Group Schema. A group the host's navigation lists screens under. The host defines the instances; a screen extension names one in `presentation.group`.",
  "type": "object",
  "properties": {
    "id": {
      "x-gts-instance-ref": "/$id"
    },
    "name": {
      "type": "string",
      "pattern": "^[a-z][a-z0-9-]*$",
      "$comment": "The group's name in the host: the key its strings and its settings use"
    }
  },
  "required": [
    "id",
    "name"
  ]
} as JSONSchema;

// @cpt-end:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-shell-schemas

/** The shell's screen domain declaration. */
// @cpt-begin:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-screen-domain
export const screenDomain: ExtensionDomain = {
  "id": "gts.frontx.mfes.ext.domain.v1~frontx.screensets.layout.screen.v1",
  "route": "screen",
  "sharedProperties": [
    "gts.frontx.mfes.comm.shared_property.v1~frontx.mfes.comm.theme.v1~",
    "gts.frontx.mfes.comm.shared_property.v1~frontx.mfes.comm.language.v1~"
  ],
// @cpt-end:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-screen-domain

// @cpt-begin:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-screen-domain
  "actions": [
    "gts.frontx.mfes.comm.action.v1~frontx.mfes.ext.load_ext.v1~",
    "gts.frontx.mfes.comm.action.v1~frontx.mfes.ext.mount_ext.v1~"
  ],
  "extensionsActions": [],
  "extensionsTypeId": "gts.frontx.mfes.ext.extension.v1~frontx.screensets.layout.screen.v1~",
  "defaultActionTimeout": 30000,
  "lifecycleStages": [
    "gts.frontx.mfes.lifecycle.stage.v1~frontx.mfes.lifecycle.init.v1"
  ],
  "extensionsLifecycleStages": [
    "gts.frontx.mfes.lifecycle.stage.v1~frontx.mfes.lifecycle.init.v1",
    "gts.frontx.mfes.lifecycle.stage.v1~frontx.mfes.lifecycle.activated.v1",
    "gts.frontx.mfes.lifecycle.stage.v1~frontx.mfes.lifecycle.deactivated.v1",
    "gts.frontx.mfes.lifecycle.stage.v1~frontx.mfes.lifecycle.destroyed.v1"
  ]
};

// @cpt-end:cpt-template-mfe-demo-algo-widgets-nested-domain-bootstrap:p1:inst-register-screen-domain
