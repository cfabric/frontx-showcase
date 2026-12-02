/**
 * The shell pieces the show_guide chain test registers on its host, written out as template-mfe's demo-mfe declares them in its own shell contract: a remote never imports shell code, so its tests carry the shell's published ids, schemas and the screen domain declaration themselves. The values are template-shell's.
 */
import type { JSONSchema } from '@gears-frontx/gts-plugin';
import type { ExtensionDomain } from '@gears-frontx/react/mfe';

/** MfeEntryMF schema type id (Module Federation variant). */
export const FRONTX_MFE_ENTRY_MF = 'gts.frontx.mfes.mfe.entry.v1~frontx.mfes.mfe.entry_mf.v1~';

/** The theme shared property schema. */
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

/** The language code schema the language property's value refers to. */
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

/** The language shared property schema. */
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

/** The screen extension schema, in the form template-mfe's demo-mfe declares it: without the shell's optional nav `group`, whose instance reference needs nav group instances this test does not register. */
export const extensionScreenSchema = {
  "$id": "gts://gts.frontx.mfes.ext.extension.v1~frontx.screensets.layout.screen.v1~",
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$comment": "Screen Extension Schema (Derived). A derived Extension type for the screen domain that adds presentation metadata for navigation menu integration.",
  "allOf": [
    {
      "$ref": "gts://gts.frontx.mfes.ext.extension.v1~"
    }
  ],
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

/** The shell's screen domain declaration. */
export const screenDomain: ExtensionDomain = {
  "id": "gts.frontx.mfes.ext.domain.v1~frontx.screensets.layout.screen.v1",
  "route": "screen",
  "sharedProperties": [
    "gts.frontx.mfes.comm.shared_property.v1~frontx.mfes.comm.theme.v1~",
    "gts.frontx.mfes.comm.shared_property.v1~frontx.mfes.comm.language.v1~"
  ],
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
