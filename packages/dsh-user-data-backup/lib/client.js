window.__ModuleLoader__.load({ id: "@hongmaple0820/dsh-user-data-backup", factory: (require) => { var module = { exports: {} }; var exports = module.exports;
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client.js
var client_exports = {};
__export(client_exports, {
  apply: () => apply,
  formatBytes: () => formatBytes,
  inject: () => inject
});
module.exports = __toCommonJS(client_exports);
var import_react4 = __toESM(require("react"), 1);
var import_dsh_client_ui_primitives3 = require("@deepseek-ai/dsh-client-ui-primitives");

// src/client.css
var client_default = '/* Every color, radius, and focus ring resolves through host --dsw-* tokens, so this section follows the active theme seamlessly. */\n\n.local-user-data {\n  --lud-ease-out: cubic-bezier(0.22, 1, 0.36, 1);\n  --lud-dur-fast: 150ms;\n  box-sizing: border-box;\n  display: flex;\n  flex-direction: column;\n  gap: 14px;\n  width: 100%;\n  max-width: 900px;\n  min-width: 0;\n  min-height: 0;\n  margin-inline: auto;\n  padding-block: 8px 20px;\n  color: var(--dsw-alias-label-primary);\n  font-size: 13px;\n  line-height: 20px;\n}\n\n.local-user-data *,\n.local-user-data *::before,\n.local-user-data *::after {\n  box-sizing: border-box;\n}\n\n.local-user-data .local-user-data-sr-only {\n  position: absolute;\n  width: 1px;\n  height: 1px;\n  padding: 0;\n  margin: -1px;\n  overflow: hidden;\n  clip: rect(0, 0, 0, 0);\n  white-space: nowrap;\n  border: 0;\n}\n\n.local-user-data .local-user-data-icon {\n  flex: none;\n  width: 15px;\n  height: 15px;\n  display: inline-block;\n  vertical-align: middle;\n}\n\n.local-user-data .local-user-data-spin {\n  animation: lud-spin 0.85s linear infinite;\n}\n\n@keyframes lud-spin {\n  to { transform: rotate(360deg); }\n}\n\n@keyframes lud-pulse {\n  0% { transform: scale(0.75); opacity: 0.7; }\n  70%, 100% { transform: scale(1.9); opacity: 0; }\n}\n\n/* \u2500\u2500 Vault Hero Header \u2500\u2500 */\n.local-user-data .local-user-data-hero {\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n  padding: 16px;\n  border: 0.5px solid var(--dsw-alias-settings-card-stroke);\n  border-radius: var(--dsw-radius-xl, 12px);\n  background: var(--dsw-alias-settings-card-fill);\n}\n\n.local-user-data .local-user-data-title-wrap {\n  display: flex;\n  align-items: flex-start;\n  gap: 12px;\n  min-width: 0;\n  flex: 1 1 280px;\n}\n\n.local-user-data .local-user-data-hero-icon {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  flex: none;\n  width: 36px;\n  height: 36px;\n  border: 0.5px solid var(--dsw-alias-border-selected, var(--dsw-alias-border-l3));\n  border-radius: var(--dsw-radius-md, 8px);\n  background: var(--dsw-alias-interactive-bg-hover-accent, var(--dsw-alias-bg-base));\n  color: var(--dsw-alias-brand-primary, var(--dsw-alias-label-primary));\n}\n\n.local-user-data .local-user-data-hero-icon .local-user-data-icon {\n  width: 18px;\n  height: 18px;\n}\n\n.local-user-data .local-user-data-head {\n  display: flex;\n  flex-direction: column;\n  gap: 3px;\n  min-width: 0;\n}\n\n.local-user-data .local-user-data-head-row {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px 12px;\n  min-width: 0;\n}\n\n.local-user-data .local-user-data-title-line {\n  display: inline-flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 7px;\n  min-width: 0;\n}\n\n.local-user-data h2 {\n  margin: 0;\n  font-size: 16px;\n  line-height: 22px;\n  font-weight: 600;\n}\n\n.local-user-data h3 {\n  margin: 0;\n  font-size: 14px;\n  line-height: 20px;\n  font-weight: 600;\n}\n\n.local-user-data h4,\n.local-user-data legend {\n  margin: 0;\n  padding: 0;\n  font-size: 13px;\n  line-height: 20px;\n  font-weight: 500;\n}\n\n.local-user-data p {\n  margin: 0;\n  min-width: 0;\n}\n\n.local-user-data .local-user-data-intro {\n  font-size: 13px;\n  line-height: 19px;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n/* \u2500\u2500 Live Cloud Status Pill & Health Metrics \u2500\u2500 */\n.local-user-data .local-user-data-status-pill {\n  appearance: none;\n  display: inline-flex;\n  align-items: center;\n  gap: 7px;\n  height: 28px;\n  padding: 0 11px;\n  border: 0.5px solid var(--dsw-alias-border-l3, var(--dsw-alias-settings-card-stroke));\n  border-radius: 999px;\n  background: var(--dsw-alias-bg-base);\n  color: var(--dsw-alias-label-secondary);\n  font: inherit;\n  font-size: 12px;\n  font-weight: 500;\n  cursor: pointer;\n  white-space: nowrap;\n  transition: background-color var(--lud-dur-fast) var(--lud-ease-out), border-color var(--lud-dur-fast) var(--lud-ease-out);\n}\n\n.local-user-data .local-user-data-status-pill:hover {\n  background: var(--dsw-alias-interactive-bg-hover);\n  color: var(--dsw-alias-label-primary);\n}\n\n.local-user-data .local-user-data-dot {\n  position: relative;\n  flex: none;\n  width: 7px;\n  height: 7px;\n  border-radius: 50%;\n  background: var(--dsw-alias-label-tertiary);\n}\n\n.local-user-data .local-user-data-dot.is-ok {\n  background: var(--dsw-alias-state-success-primary, #16a34a);\n}\n\n.local-user-data .local-user-data-dot.is-ok::after {\n  content: "";\n  position: absolute;\n  inset: -3px;\n  border-radius: 50%;\n  border: 1.5px solid var(--dsw-alias-state-success-primary, #16a34a);\n  animation: lud-pulse 2.6s var(--lud-ease-out) infinite;\n}\n\n.local-user-data .local-user-data-dot.is-err {\n  background: var(--dsw-alias-state-error-primary, #dc2626);\n}\n\n.local-user-data .local-user-data-metrics {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr));\n  gap: 8px;\n}\n\n.local-user-data .local-user-data-metric {\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  padding: 8px 10px;\n  border: 0.5px solid var(--dsw-alias-border-l2, var(--dsw-alias-settings-card-stroke));\n  border-radius: var(--dsw-radius-md, 8px);\n  background: var(--dsw-alias-bg-base);\n}\n\n.local-user-data .local-user-data-metric-label {\n  display: inline-flex;\n  align-items: center;\n  gap: 5px;\n  font-size: 11px;\n  line-height: 16px;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.local-user-data .local-user-data-metric-label .local-user-data-icon {\n  width: 13px;\n  height: 13px;\n}\n\n.local-user-data .local-user-data-metric-value {\n  font-size: 15px;\n  line-height: 20px;\n  font-weight: 600;\n  font-variant-numeric: tabular-nums;\n}\n\n.local-user-data .local-user-data-metric-sub {\n  font-size: 11px;\n  font-weight: 400;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n/* \u2500\u2500 Segmented Workspace Tabs \u2500\u2500 */\n.local-user-data .local-user-data-tabs {\n  display: inline-flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 3px;\n  align-self: flex-start;\n  padding: 3px;\n  border: 0.5px solid var(--dsw-alias-settings-card-stroke);\n  border-radius: var(--dsw-radius-md, 9px);\n  background: var(--dsw-alias-settings-card-fill);\n}\n\n.local-user-data .local-user-data-tab {\n  appearance: none;\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  height: 30px;\n  padding: 0 12px;\n  border: 0.5px solid transparent;\n  border-radius: var(--dsw-radius-sm, 6px);\n  background: transparent;\n  color: var(--dsw-alias-label-secondary);\n  font: inherit;\n  font-size: 13px;\n  font-weight: 500;\n  cursor: pointer;\n  white-space: nowrap;\n  transition: background-color var(--lud-dur-fast) var(--lud-ease-out), color var(--lud-dur-fast) var(--lud-ease-out), border-color var(--lud-dur-fast) var(--lud-ease-out);\n}\n\n.local-user-data .local-user-data-tab:hover {\n  color: var(--dsw-alias-label-primary);\n  background: var(--dsw-alias-interactive-bg-hover);\n}\n\n.local-user-data .local-user-data-tab[aria-selected="true"] {\n  background: var(--dsw-alias-bg-base);\n  border-color: var(--dsw-alias-border-l3, var(--dsw-alias-settings-card-stroke));\n  color: var(--dsw-alias-label-primary);\n  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);\n}\n\n.local-user-data .local-user-data-tab-count {\n  padding: 0 5px;\n  border-radius: 999px;\n  background: var(--dsw-alias-settings-card-fill);\n  color: var(--dsw-alias-label-secondary);\n  font-size: 11px;\n  line-height: 16px;\n  font-variant-numeric: tabular-nums;\n}\n\n.local-user-data .local-user-data-panel {\n  display: flex;\n  flex-direction: column;\n  gap: 14px;\n  min-width: 0;\n}\n\n.local-user-data .local-user-data-panel[hidden] {\n  display: none;\n}\n\n/* \u2500\u2500 Badges, Hints & Typography \u2500\u2500 */\n.local-user-data .local-user-data-badge {\n  display: inline-flex;\n  align-items: center;\n  gap: 5px;\n  padding: 2px 8px;\n  border: 0.5px solid var(--dsw-alias-settings-card-stroke);\n  border-radius: var(--dsw-radius-sm, 6px);\n  background: var(--dsw-alias-bg-base);\n  color: var(--dsw-alias-label-secondary);\n  font-size: 12px;\n  line-height: 18px;\n  font-variant-numeric: tabular-nums;\n}\n\n.local-user-data .local-user-data-hint {\n  color: var(--dsw-alias-label-tertiary);\n  font-size: 12px;\n  line-height: 18px;\n}\n\n.local-user-data .local-user-data-empty {\n  padding: 14px;\n  border: 0.5px dashed var(--dsw-alias-border-l3, var(--dsw-alias-settings-card-stroke));\n  border-radius: var(--dsw-radius-md, 8px);\n  background: var(--dsw-alias-bg-base);\n  color: var(--dsw-alias-label-tertiary);\n  font-size: 12px;\n  text-align: center;\n}\n\n.local-user-data .local-user-data-mono {\n  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;\n  font-size: 12px;\n}\n\n/* \u2500\u2500 Cards & Layout Grids \u2500\u2500 */\n.local-user-data .local-user-data-card {\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n  min-width: 0;\n  min-height: 0;\n  padding: 16px;\n  border: 0.5px solid var(--dsw-alias-settings-card-stroke);\n  border-radius: var(--dsw-radius-xl, 12px);\n  background: var(--dsw-alias-settings-card-fill);\n}\n\n.local-user-data .local-user-data-grid-two {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));\n  gap: 14px;\n  min-width: 0;\n}\n\n.local-user-data .local-user-data-push-bottom {\n  margin-top: auto;\n}\n\n.local-user-data .local-user-data-preview {\n  border-color: var(--dsw-alias-border-selected);\n  box-shadow: inset 0 0 0 0.5px var(--dsw-alias-border-selected);\n}\n\n.local-user-data .local-user-data-provenance {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px 14px;\n  padding: 8px 10px;\n  border: 0.5px solid var(--dsw-alias-border-l2, var(--dsw-alias-settings-card-stroke));\n  border-radius: var(--dsw-radius-md, 8px);\n  background: var(--dsw-alias-bg-base);\n  color: var(--dsw-alias-label-secondary);\n  font-size: 12px;\n  line-height: 18px;\n}\n\n.local-user-data ul {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  margin: 0;\n  min-width: 0;\n  padding-inline-start: 20px;\n}\n\n.local-user-data li {\n  min-width: 0;\n  overflow-wrap: anywhere;\n}\n\n/* \u2500\u2500 Form Fieldsets & Selectable Cards \u2500\u2500 */\n.local-user-data fieldset {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));\n  gap: 10px;\n  min-width: 0;\n  margin: 0;\n  padding: 0;\n  border: 0;\n}\n\n.local-user-data fieldset > fieldset,\n.local-user-data fieldset > p,\n.local-user-data .local-user-data-provider-grid,\n.local-user-data .local-user-data-mode-grid,\n.local-user-data .local-user-data-option-wide {\n  grid-column: 1 / -1;\n}\n\n.local-user-data .local-user-data-option {\n  display: flex;\n  align-items: flex-start;\n  gap: 9px;\n  min-width: 0;\n  padding: 10px 12px;\n  border: 0.5px solid var(--dsw-alias-settings-card-stroke);\n  border-radius: var(--dsw-radius-md, 8px);\n  background: var(--dsw-alias-bg-base);\n  cursor: pointer;\n  transition: border-color var(--lud-dur-fast) var(--lud-ease-out), background-color var(--lud-dur-fast) var(--lud-ease-out);\n}\n\n.local-user-data .local-user-data-option-body {\n  display: flex;\n  flex-direction: column;\n  gap: 3px;\n  min-width: 0;\n  flex: 1;\n}\n\n.local-user-data .local-user-data-option-head {\n  display: inline-flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 6px;\n  line-height: 18px;\n}\n\n.local-user-data .local-user-data-option-title {\n  font-weight: 500;\n}\n\n.local-user-data .local-user-data-option-desc {\n  color: var(--dsw-alias-label-tertiary);\n  font-size: 12px;\n  line-height: 17px;\n  font-weight: 400;\n}\n\n.local-user-data .local-user-data-option:has(:checked) {\n  border-color: var(--dsw-alias-border-selected);\n  box-shadow: inset 0 0 0 1px var(--dsw-alias-border-selected);\n  background: var(--dsw-alias-interactive-bg-hover-accent);\n}\n\n.local-user-data .local-user-data-option-warn {\n  border-color: var(--dsw-alias-state-error-secondary);\n}\n\n/* \u2500\u2500 Visual Cloud Provider & GitHub Mode Cards \u2500\u2500 */\n.local-user-data .local-user-data-provider-grid {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(min(170px, 100%), 1fr));\n  gap: 8px;\n}\n\n.local-user-data .local-user-data-mode-grid {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr));\n  gap: 8px;\n}\n\n.local-user-data .local-user-data-provider-card,\n.local-user-data .local-user-data-mode-card {\n  position: relative;\n  display: flex;\n  flex-direction: column;\n  gap: 3px;\n  padding: 10px 12px;\n  border: 0.5px solid var(--dsw-alias-settings-card-stroke);\n  border-radius: var(--dsw-radius-md, 8px);\n  background: var(--dsw-alias-settings-card-fill);\n  cursor: pointer;\n  transition: border-color var(--lud-dur-fast) var(--lud-ease-out), background-color var(--lud-dur-fast) var(--lud-ease-out);\n}\n\n.local-user-data .local-user-data-provider-card.is-selected,\n.local-user-data .local-user-data-mode-card.is-selected {\n  border-color: var(--dsw-alias-border-selected);\n  box-shadow: inset 0 0 0 1px var(--dsw-alias-border-selected);\n  background: var(--dsw-alias-interactive-bg-hover-accent);\n}\n\n.local-user-data .local-user-data-provider-head {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  font-size: 13px;\n  line-height: 18px;\n}\n\n/* \u2500\u2500 Interactive Dropzone \u2500\u2500 */\n.local-user-data .local-user-data-dropzone {\n  position: relative;\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  justify-content: center;\n  gap: 6px;\n  min-height: 74px;\n  padding: 12px 14px;\n  border: 1px dashed var(--dsw-alias-border-l3, var(--dsw-alias-settings-card-stroke));\n  border-radius: var(--dsw-radius-md, 8px);\n  background: var(--dsw-alias-bg-base);\n  color: var(--dsw-alias-label-secondary);\n  text-align: center;\n  cursor: pointer;\n  transition: border-color var(--lud-dur-fast) var(--lud-ease-out), background-color var(--lud-dur-fast) var(--lud-ease-out);\n}\n\n.local-user-data .local-user-data-dropzone.is-dragging,\n.local-user-data .local-user-data-dropzone.has-file {\n  border-style: solid;\n  border-color: var(--dsw-alias-border-selected);\n  background: var(--dsw-alias-interactive-bg-hover-accent);\n  color: var(--dsw-alias-label-primary);\n}\n\n.local-user-data .local-user-data-file-hidden {\n  position: absolute;\n  inset: 0;\n  opacity: 0;\n  width: 100%;\n  height: 100%;\n  cursor: pointer;\n}\n\n.local-user-data .local-user-data-dropzone-text {\n  font-size: 12px;\n  line-height: 18px;\n  overflow-wrap: anywhere;\n}\n\n/* \u2500\u2500 Inputs, Checks & Presets \u2500\u2500 */\n.local-user-data .local-user-data-checks {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 8px 16px;\n  min-width: 0;\n}\n\n.local-user-data .local-user-data-check {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  min-width: 0;\n  cursor: pointer;\n}\n\n.local-user-data .local-user-data-field {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  min-width: 0;\n}\n\n.local-user-data .local-user-data-field-label {\n  display: inline-flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 6px;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-secondary);\n}\n\n.local-user-data input:not([type=checkbox]):not([type=radio]):not([type=file]),\n.local-user-data select {\n  box-sizing: border-box;\n  width: 100%;\n  max-width: 100%;\n  min-width: 0;\n  height: 32px;\n  padding: 0 10px;\n  border: 0.5px solid var(--dsw-alias-border-l3);\n  border-radius: var(--dsw-radius-sm, 6px);\n  background: var(--dsw-alias-bg-base);\n  color: inherit;\n  font: inherit;\n}\n\n.local-user-data input[type=checkbox] {\n  flex: none;\n  margin: 2px 0 0;\n  accent-color: var(--dsw-alias-brand-primary);\n}\n\n.local-user-data .local-user-data-presets {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 4px;\n  margin-top: 2px;\n}\n\n.local-user-data .local-user-data-chip {\n  appearance: none;\n  height: 22px;\n  padding: 0 8px;\n  border: 0.5px solid var(--dsw-alias-border-l3, var(--dsw-alias-settings-card-stroke));\n  border-radius: 999px;\n  background: var(--dsw-alias-bg-base);\n  color: var(--dsw-alias-label-secondary);\n  font: inherit;\n  font-size: 11px;\n  cursor: pointer;\n  transition: background-color var(--lud-dur-fast) var(--lud-ease-out), border-color var(--lud-dur-fast) var(--lud-ease-out);\n}\n\n.local-user-data .local-user-data-chip.is-active {\n  border-color: var(--dsw-alias-border-selected);\n  background: var(--dsw-alias-interactive-bg-hover-accent);\n  color: var(--dsw-alias-label-primary);\n  font-weight: 500;\n}\n\n.local-user-data .local-user-data-search {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  flex: 1 1 200px;\n  max-width: 280px;\n  height: 28px;\n  padding: 0 8px;\n  border: 0.5px solid var(--dsw-alias-border-l3);\n  border-radius: var(--dsw-radius-sm, 6px);\n  background: var(--dsw-alias-bg-base);\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.local-user-data .local-user-data-search input {\n  border: 0;\n  height: 100%;\n  padding: 0;\n  background: transparent;\n  color: var(--dsw-alias-label-primary);\n  font-size: 12px;\n  outline: none;\n}\n\n.local-user-data :focus-visible,\n.local-user-data .local-user-data-dropzone:has(:focus-visible),\n.local-user-data .local-user-data-provider-card:has(:focus-visible),\n.local-user-data .local-user-data-mode-card:has(:focus-visible) {\n  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)));\n  outline-offset: 2px;\n}\n\n.local-user-data .local-user-data-search:focus-within {\n  border-color: var(--dsw-alias-border-selected);\n}\n\n/* \u2500\u2500 Feedback Rows & Callouts \u2500\u2500 */\n.local-user-data [role=status],\n.local-user-data [role=alert] {\n  min-width: 0;\n  padding: 8px 12px;\n  border: 0.5px solid var(--dsw-alias-settings-card-stroke);\n  border-radius: var(--dsw-radius-md, 8px);\n  background: var(--dsw-alias-bg-base);\n}\n\n.local-user-data .local-user-data-feedback {\n  display: flex;\n  align-items: center;\n  gap: 7px;\n}\n\n.local-user-data [role=status] {\n  color: var(--dsw-alias-label-secondary);\n}\n\n.local-user-data [role=alert] {\n  border-color: var(--dsw-alias-state-error-secondary);\n  color: var(--dsw-alias-state-error-primary);\n}\n\n.local-user-data .local-user-data-callout-warn {\n  display: flex;\n  align-items: center;\n  gap: 7px;\n  padding: 8px 12px;\n  border: 0.5px solid var(--dsw-alias-state-error-secondary);\n  border-radius: var(--dsw-radius-md, 8px);\n  background: var(--dsw-alias-bg-base);\n  color: var(--dsw-alias-state-error-primary);\n}\n\n/* \u2500\u2500 Preview Table & Chips \u2500\u2500 */\n.local-user-data .local-user-data-scroll {\n  min-width: 0;\n  min-height: 0;\n  max-width: 100%;\n  max-height: min(360px, 60vh);\n  overflow: auto;\n  overscroll-behavior: contain;\n  border: 0.5px solid var(--dsw-alias-border-l2, var(--dsw-alias-settings-card-stroke));\n  border-radius: var(--dsw-radius-md, 8px);\n  background: var(--dsw-alias-bg-base);\n}\n\n.local-user-data .local-user-data-table {\n  width: 100%;\n  min-width: 0;\n  border-collapse: collapse;\n  font: inherit;\n  font-variant-numeric: tabular-nums;\n}\n\n.local-user-data .local-user-data-table th,\n.local-user-data .local-user-data-table td {\n  padding: 7px 10px;\n  text-align: start;\n  vertical-align: middle;\n  overflow-wrap: anywhere;\n}\n\n.local-user-data .local-user-data-table th:not(:first-child),\n.local-user-data .local-user-data-table td:not(:first-child) {\n  white-space: nowrap;\n  overflow-wrap: normal;\n}\n\n.local-user-data .local-user-data-table thead th {\n  font-weight: 500;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary);\n  border-bottom: 0.5px solid var(--dsw-alias-border-l2);\n}\n\n.local-user-data .local-user-data-table tbody tr + tr > * {\n  border-top: 0.5px solid var(--dsw-alias-border-l2);\n}\n\n.local-user-data .local-user-data-settings-preview {\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n}\n\n.local-user-data .local-user-data-chips {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px;\n}\n\n.local-user-data .local-user-data-path {\n  overflow-wrap: anywhere;\n  color: var(--dsw-alias-label-secondary);\n}\n\n.local-user-data .local-user-data-actions {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 8px;\n  min-width: 0;\n}\n\n/* \u2500\u2500 Summary, Pills, Destination & History \u2500\u2500 */\n.local-user-data .local-user-data-summary {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  min-width: 0;\n  padding: 12px;\n  border: 0.5px solid var(--dsw-alias-settings-card-stroke);\n  border-radius: var(--dsw-radius-md, 8px);\n  background: var(--dsw-alias-bg-base);\n}\n\n.local-user-data .local-user-data-summary-row {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 8px;\n  min-width: 0;\n}\n\n.local-user-data .local-user-data-summary-target {\n  overflow-wrap: anywhere;\n  color: var(--dsw-alias-label-primary);\n}\n\n.local-user-data .local-user-data-summary-meta {\n  color: var(--dsw-alias-label-tertiary);\n  font-size: 12px;\n  line-height: 18px;\n  font-variant-numeric: tabular-nums;\n}\n\n.local-user-data .local-user-data-pill {\n  display: inline-flex;\n  align-items: center;\n  gap: 4px;\n  padding: 1px 7px;\n  border: 0.5px solid var(--dsw-alias-settings-card-stroke);\n  border-radius: 999px;\n  background: var(--dsw-alias-settings-card-fill);\n  color: var(--dsw-alias-label-secondary);\n  font-size: 11px;\n  line-height: 16px;\n  font-weight: 500;\n}\n\n.local-user-data .local-user-data-pill .local-user-data-icon {\n  width: 12px;\n  height: 12px;\n}\n\n.local-user-data .local-user-data-pill-accent {\n  border-color: var(--dsw-alias-border-selected);\n  background: var(--dsw-alias-interactive-bg-hover-accent);\n  color: var(--dsw-alias-label-primary);\n}\n\n.local-user-data .local-user-data-pill-warn {\n  border-color: var(--dsw-alias-state-error-secondary);\n  color: var(--dsw-alias-state-error-primary);\n}\n\n.local-user-data .local-user-data-warnings {\n  color: var(--dsw-alias-label-secondary);\n  font-size: 12px;\n  line-height: 18px;\n}\n\n.local-user-data .local-user-data-result-group {\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n}\n\n.local-user-data .local-user-data-destination {\n  min-width: 0;\n  border: 0.5px solid var(--dsw-alias-settings-card-stroke);\n  border-radius: var(--dsw-radius-md, 8px);\n  background: var(--dsw-alias-bg-base);\n}\n\n.local-user-data .local-user-data-destination > summary {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  padding: 9px 12px;\n  border-radius: inherit;\n  font-weight: 500;\n  cursor: pointer;\n}\n\n.local-user-data .local-user-data-destination > fieldset {\n  padding: 6px 12px 12px;\n}\n\n.local-user-data .local-user-data-destination-footer {\n  padding: 0 12px 12px;\n}\n\n.local-user-data .local-user-data-history {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n}\n\n.local-user-data .local-user-data-remote-list {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  min-height: 0;\n  max-height: min(340px, 50vh);\n  margin: 0;\n  padding: 0;\n  list-style: none;\n  overflow-y: auto;\n  overscroll-behavior: contain;\n}\n\n.local-user-data .local-user-data-remote-item {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  min-width: 0;\n  padding: 10px 12px;\n  border: 0.5px solid var(--dsw-alias-settings-card-stroke);\n  border-radius: var(--dsw-radius-md, 8px);\n  background: var(--dsw-alias-bg-base);\n}\n\n.local-user-data .local-user-data-remote-meta {\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  flex: 1 1 220px;\n  min-width: 0;\n}\n\n.local-user-data .local-user-data-remote-title {\n  font-weight: 500;\n  font-variant-numeric: tabular-nums;\n}\n\n.local-user-data .local-user-data-remote-sub {\n  color: var(--dsw-alias-label-tertiary);\n  font-size: 12px;\n  overflow-wrap: anywhere;\n}\n\n@media (hover: hover) {\n  .local-user-data .local-user-data-option:not(:has(:checked)):hover,\n  .local-user-data .local-user-data-provider-card:not(.is-selected):hover,\n  .local-user-data .local-user-data-mode-card:not(.is-selected):hover,\n  .local-user-data .local-user-data-dropzone:hover,\n  .local-user-data .local-user-data-chip:not(.is-active):hover,\n  .local-user-data .local-user-data-check:hover,\n  .local-user-data .local-user-data-destination > summary:hover {\n    background: var(--dsw-alias-interactive-bg-hover);\n  }\n}\n\n@media (pointer: coarse) {\n  .local-user-data input:not([type=checkbox]):not([type=radio]):not([type=file]),\n  .local-user-data select {\n    height: auto;\n    min-height: 44px;\n    font-size: 16px;\n  }\n\n  .local-user-data button,\n  .local-user-data summary,\n  .local-user-data .local-user-data-option,\n  .local-user-data .local-user-data-provider-card,\n  .local-user-data .local-user-data-mode-card,\n  .local-user-data .local-user-data-check {\n    min-height: 44px;\n  }\n}\n\n@media (prefers-reduced-motion: reduce) {\n  .local-user-data .local-user-data-spin,\n  .local-user-data .local-user-data-dot.is-ok::after {\n    animation: none;\n  }\n}\n';

// src/remote-client.js
var import_react2 = __toESM(require("react"), 1);
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");

// src/icons.js
var import_react = __toESM(require("react"), 1);
var h = import_react.default.createElement;
function svg(props, ...children) {
  return h("svg", {
    xmlns: "http://www.w3.org/2000/svg",
    viewBox: "0 0 16 16",
    width: 15,
    height: 15,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.4,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true",
    className: "local-user-data-icon",
    ...props
  }, ...children);
}
var IconShield = (props) => svg(
  props,
  h("path", { d: "M8 1.75 13 3.8v3.9c0 3.1-2.1 5.45-5 6.55-2.9-1.1-5-3.45-5-6.55V3.8L8 1.75Z" }),
  h("path", { d: "m5.8 8.1 1.5 1.5 3-3.1" })
);
var IconCloud = (props) => svg(
  props,
  h("path", { d: "M4.5 12.25h7.25a2.75 2.75 0 0 0 .35-5.48A4 4 0 0 0 4.35 5.6 2.5 2.5 0 0 0 4.5 12.25Z" })
);
var IconCloudUpload = (props) => svg(
  props,
  h("path", { d: "M4.3 11.75A2.5 2.5 0 0 1 4.1 6.8a4 4 0 0 1 7.65-.9 2.6 2.6 0 0 1 .4 5.15" }),
  h("path", { d: "M8 14V8.5m0 0-2 2m2-2 2 2" })
);
var IconCloudDownload = (props) => svg(
  props,
  h("path", { d: "M4.3 11.75A2.5 2.5 0 0 1 4.1 6.8a4 4 0 0 1 7.65-.9 2.6 2.6 0 0 1 .4 5.15" }),
  h("path", { d: "M8 8.5V14m0 0-2-2m2 2 2-2" })
);
var IconGithub = (props) => svg(
  { ...props, fill: "currentColor", stroke: "none" },
  h("path", {
    fillRule: "evenodd",
    clipRule: "evenodd",
    d: "M8 1.5a6.5 6.5 0 0 0-2.05 12.67c.33.06.45-.14.45-.31v-1.1c-1.81.39-2.2-.87-2.2-.87-.3-.75-.72-.95-.72-.95-.6-.4.04-.4.04-.4.66.05 1 .68 1 .68.58 1 1.53.71 1.9.55.06-.42.23-.71.42-.88-1.45-.16-2.97-.72-2.97-3.22 0-.71.26-1.3.68-1.75-.07-.17-.3-.83.06-1.73 0 0 .55-.18 1.8.67a6.2 6.2 0 0 1 3.28 0c1.25-.85 1.8-.67 1.8-.67.36.9.13 1.56.07 1.73.42.45.67 1.04.67 1.75 0 2.5-1.52 3.06-2.98 3.22.24.2.45.6.45 1.2v1.78c0 .18.12.38.45.31A6.5 6.5 0 0 0 8 1.5Z"
  })
);
var IconServer = (props) => svg(
  props,
  h("rect", { x: 2.25, y: 2.5, width: 11.5, height: 4.5, rx: 1.2 }),
  h("rect", { x: 2.25, y: 9, width: 11.5, height: 4.5, rx: 1.2 }),
  h("circle", { cx: 4.75, cy: 4.75, r: 0.6, fill: "currentColor", stroke: "none" }),
  h("circle", { cx: 4.75, cy: 11.25, r: 0.6, fill: "currentColor", stroke: "none" })
);
var IconDatabase = (props) => svg(
  props,
  h("ellipse", { cx: 8, cy: 3.75, rx: 5.25, ry: 1.85 }),
  h("path", { d: "M2.75 3.75v8.5c0 1.02 2.35 1.85 5.25 1.85s5.25-.83 5.25-1.85v-8.5" }),
  h("path", { d: "M2.75 8c0 1.02 2.35 1.85 5.25 1.85S13.25 9.02 13.25 8" })
);
var IconDownload = (props) => svg(
  props,
  h("path", { d: "M8 2.5v7.25m0 0-2.75-2.75M8 9.75l2.75-2.75" }),
  h("path", { d: "M2.75 11.25v1.5a1 1 0 0 0 1 1h8.5a1 1 0 0 0 1-1v-1.5" })
);
var IconUpload = (props) => svg(
  props,
  h("path", { d: "M8 9.75V2.5m0 0L5.25 5.25M8 2.5l2.75 2.75" }),
  h("path", { d: "M2.75 11.25v1.5a1 1 0 0 0 1 1h8.5a1 1 0 0 0 1-1v-1.5" })
);
var IconHistory = (props) => svg(
  props,
  h("path", { d: "M3.1 6.2A5.25 5.25 0 1 1 3.7 11" }),
  h("path", { d: "M2.75 3.25v3.2h3.2" }),
  h("path", { d: "M8 5.25V8l2 1.25" })
);
var IconRefresh = (props) => svg(
  props,
  h("path", { d: "M13.25 8a5.25 5.25 0 0 1-9.3 3.3" }),
  h("path", { d: "M2.75 8a5.25 5.25 0 0 1 9.3-3.3" }),
  h("path", { d: "M12.3 2.5v2.4H9.9" }),
  h("path", { d: "M3.7 13.5v-2.4h2.4" })
);
var IconCheck = (props) => svg(
  props,
  h("path", { d: "m3.25 8.25 3 3 6.5-6.5" })
);
var IconAlert = (props) => svg(
  props,
  h("path", { d: "M8 2.25 14 13H2L8 2.25Z" }),
  h("path", { d: "M8 6.25v3" }),
  h("circle", { cx: 8, cy: 11.1, r: 0.55, fill: "currentColor", stroke: "none" })
);
var IconLock = (props) => svg(
  props,
  h("rect", { x: 3.25, y: 7.25, width: 9.5, height: 6.5, rx: 1.5 }),
  h("path", { d: "M5.5 7.25V5.25a2.5 2.5 0 0 1 5 0v2" })
);
var IconFile = (props) => svg(
  props,
  h("path", { d: "M4 2.25h5.25L12.5 5.5v8.25a.75.75 0 0 1-.75.75H4a.75.75 0 0 1-.75-.75V3a.75.75 0 0 1 .75-.75Z" }),
  h("path", { d: "M9 2.25V5.5h3.5" })
);
var IconSliders = (props) => svg(
  props,
  h("path", { d: "M2.5 4.5h11M2.5 8h11M2.5 11.5h11" }),
  h("circle", { cx: 5.5, cy: 4.5, r: 1.25, fill: "var(--dsw-alias-bg-base)" }),
  h("circle", { cx: 10.5, cy: 8, r: 1.25, fill: "var(--dsw-alias-bg-base)" }),
  h("circle", { cx: 6.5, cy: 11.5, r: 1.25, fill: "var(--dsw-alias-bg-base)" })
);
var IconChat = (props) => svg(
  props,
  h("path", { d: "M3 3.25h10a1 1 0 0 1 1 1v6.25a1 1 0 0 1-1 1H6.5L3.25 13.75V11.5H3a1 1 0 0 1-1-1V4.25a1 1 0 0 1 1-1Z" })
);
var IconSidebar = (props) => svg(
  props,
  h("rect", { x: 2, y: 2.5, width: 12, height: 11, rx: 1.5 }),
  h("path", { d: "M6 2.5v11" })
);
var IconTag = (props) => svg(
  props,
  h("path", { d: "M2.5 8.3V3.25a.75.75 0 0 1 .75-.75h5.05a.75.75 0 0 1 .53.22l4.45 4.45a.75.75 0 0 1 0 1.06l-4.55 4.55a.75.75 0 0 1-1.06 0L2.72 8.83a.75.75 0 0 1-.22-.53Z" }),
  h("circle", { cx: 5.6, cy: 5.6, r: 0.75, fill: "currentColor", stroke: "none" })
);
var IconBranch = (props) => svg(
  props,
  h("circle", { cx: 4.5, cy: 3.75, r: 1.4 }),
  h("circle", { cx: 4.5, cy: 12.25, r: 1.4 }),
  h("circle", { cx: 11.5, cy: 6, r: 1.4 }),
  h("path", { d: "M4.5 5.15v5.7M11.5 7.4c0 2.3-2 3.1-7 3.1" })
);
var IconSearch = (props) => svg(
  props,
  h("circle", { cx: 7.25, cy: 7.25, r: 4.5 }),
  h("path", { d: "m10.6 10.6 2.9 2.9" })
);

// src/remote-client.js
var remoteCopy = {
  en: {
    destination: "Destination settings",
    remote: "Cloud sync & remote backups",
    remoteIntro: "Sync verified backups to a GitHub repository, WebDAV server, or S3-compatible storage. Secrets stay in the host credential provider and automatic backups exclude credentials.",
    kind: "Storage provider",
    kindGithub: "GitHub",
    kindGithubDesc: "Private repo via Releases or Branch",
    kindWebdav: "WebDAV",
    kindWebdavDesc: "Nextcloud, NAS, or DAV server",
    kindS3: "S3 Storage",
    kindS3Desc: "AWS S3, R2, MinIO, SeaweedFS",
    githubMode: "GitHub sync mode",
    githubModeReleases: "Release Assets (Recommended)",
    githubModeReleasesDesc: "Direct binary uploads, up to 64 MiB, deleting old backups frees space with zero Git history bloat.",
    githubModeContents: "Repository Branch Directory",
    githubModeContentsDesc: "Commits ZIP archives into a branch folder so you can browse them directly in the repo tree.",
    endpoint: "HTTPS endpoint",
    githubEndpoint: "GitHub API endpoint",
    prefix: "Backup directory",
    releaseTag: "Release tag name",
    bucket: "Bucket",
    region: "Region",
    pathStyle: "Use path-style S3 URLs",
    repo: "Repository (owner/repo)",
    branch: "Branch",
    token: "Personal Access Token",
    githubHint: "Use a private repository and a Fine-grained PAT with Contents (Read and write) permission. Missing branches or releases are bootstrapped automatically on first sync.",
    username: "Username",
    password: "Password",
    accessKey: "Access key",
    secretKey: "Secret key",
    sessionToken: "Session token (optional)",
    secretHint: "Leave secret fields empty to keep their saved values.",
    secretSaved: "Saved",
    secretSavedPlaceholder: "Saved \u2014 leave empty to keep",
    credentialsUnavailable: "Host credential provider is unavailable; new secrets cannot be saved.",
    keep: "Backups to keep",
    interval: "Automatic sync interval (minutes; 0 = manual only)",
    intervalOff: "Off",
    interval15m: "15m",
    interval1h: "1h",
    interval6h: "6h",
    interval24h: "24h",
    saveRemote: "Save destination",
    clearRemote: "Remove destination",
    confirmClearRemote: "Confirm removal",
    unsavedChanges: "Unsaved changes",
    testRemote: "Test connection",
    pushRemote: "Back up now",
    pullLatestRemote: "Preview latest",
    listRemote: "Refresh list",
    downloadRemote: "Download",
    previewRemote: "Preview restore",
    deleteRemote: "Delete",
    confirmDeleteRemote: "Confirm deletion",
    cancelRemote: "Cancel",
    noBackups: "No remote backups found yet.",
    noMatchingBackups: "No backups match the current filter.",
    remoteSearchPlaceholder: "Filter backups by date or filename\u2026",
    remoteLatestBadge: "Latest",
    remoteSaved: "Destination saved.",
    remoteCleared: "Destination removed.",
    remotePassed: "Destination connection verified.",
    remotePushed: "Backup uploaded and verified.",
    remoteDeleted: "Backup deleted.",
    remoteBusy: "Running remote operation\u2026",
    remoteNever: "No backup has run yet.",
    remoteLast: "Last sync",
    remoteNext: "Next auto sync",
    remoteManual: "Manual sync only",
    remoteFailed: "Last sync failed",
    remoteRetentionFailed: "The new backup was verified, but old backups could not all be removed.",
    remoteComponents: "Components for remote backups",
    remoteUnconfigured: "Choose a cloud provider below and save your destination to start syncing.",
    remotePreviewHint: "Preview restore uses the scope checkboxes selected in the Local & Recovery tab.",
    remoteBackupsTitle: "Cloud backup history"
  },
  zh: {
    destination: "\u76EE\u6807\u8BBE\u7F6E",
    remote: "\u4E91\u7AEF\u540C\u6B65\u4E0E\u8FDC\u7A0B\u5907\u4EFD",
    remoteIntro: "\u652F\u6301 GitHub \u4ED3\u5E93\u3001WebDAV \u4E0E S3 \u517C\u5BB9\u5B58\u50A8\u3002\u6240\u6709\u4EE4\u724C\u4E0E\u5BC6\u94A5\u7531\u5BBF\u4E3B\u51ED\u636E\u670D\u52A1\u52A0\u5BC6\u4FDD\u7BA1\uFF0C\u81EA\u52A8\u540C\u6B65\u9ED8\u8BA4\u6392\u9664\u672A\u52A0\u5BC6\u51ED\u636E\u3002",
    kind: "\u540C\u6B65\u65B9\u5F0F",
    kindGithub: "GitHub \u4ED3\u5E93",
    kindGithubDesc: "\u79C1\u6709\u4ED3\u5E93 Releases \u6216\u76EE\u5F55\u5206\u652F",
    kindWebdav: "WebDAV",
    kindWebdavDesc: "\u575A\u679C\u4E91\u3001Nextcloud\u3001NAS \u7B49",
    kindS3: "S3 \u517C\u5BB9\u5B58\u50A8",
    kindS3Desc: "AWS S3\u3001R2\u3001MinIO\u3001OSS \u7B49",
    githubMode: "GitHub \u5B58\u50A8\u6A21\u5F0F",
    githubModeReleases: "Releases \u9644\u4EF6\u6A21\u5F0F\uFF08\u63A8\u8350\uFF09",
    githubModeReleasesDesc: "\u4E8C\u8FDB\u5236\u76F4\u4F20\u65E0 Base64 \u81A8\u80C0\uFF0C\u5220\u9664\u65E7\u5907\u4EFD\u771F\u6B63\u91CA\u653E\u7A7A\u95F4\uFF0C\u96F6 Git \u63D0\u4EA4\u5386\u53F2\u5783\u573E\u3002",
    githubModeContents: "\u4ED3\u5E93\u76EE\u5F55\u5206\u652F\u6A21\u5F0F",
    githubModeContentsDesc: "\u4F5C\u4E3A\u6587\u4EF6\u63D0\u4EA4\u5230\u6307\u5B9A\u5206\u652F\u76EE\u5F55\uFF0C\u53EF\u5728 GitHub \u7F51\u9875\u76F4\u63A5\u6D4F\u89C8\uFF0C\u7F3A\u5931\u5206\u652F\u81EA\u52A8\u521B\u5EFA\u3002",
    endpoint: "HTTPS \u5730\u5740",
    githubEndpoint: "GitHub API \u5730\u5740",
    prefix: "\u5907\u4EFD\u76EE\u5F55",
    releaseTag: "Release \u6807\u7B7E\u540D",
    bucket: "\u5B58\u50A8\u6876",
    region: "\u533A\u57DF",
    pathStyle: "\u4F7F\u7528 S3 \u8DEF\u5F84\u5F62\u5F0F\u5730\u5740",
    repo: "\u4ED3\u5E93\uFF08owner/repo\uFF09",
    branch: "\u5206\u652F",
    token: "\u4E2A\u4EBA\u8BBF\u95EE\u4EE4\u724C\uFF08PAT\uFF09",
    githubHint: "\u5F3A\u70C8\u5EFA\u8BAE\u4F7F\u7528\u79C1\u6709\u4ED3\u5E93\uFF0C\u5E76\u914D\u7F6E\u5177\u6709 Contents\uFF08\u8BFB/\u5199\uFF09\u6743\u9650\u7684 Fine-grained PAT\u3002\u9996\u6B21\u540C\u6B65\u65F6\u82E5\u4ED3\u5E93\u4E3A\u7A7A\u3001\u5206\u652F\u6216 Release \u5C1A\u672A\u521B\u5EFA\u5C06\u81EA\u52A8\u521D\u59CB\u5316\u3002",
    username: "\u7528\u6237\u540D",
    password: "\u5BC6\u7801",
    accessKey: "\u8BBF\u95EE\u5BC6\u94A5\u6807\u8BC6",
    secretKey: "\u8BBF\u95EE\u5BC6\u94A5",
    sessionToken: "\u4E34\u65F6\u4EE4\u724C\uFF08\u53EF\u9009\uFF09",
    secretHint: "\u5BC6\u94A5\u6216\u4EE4\u724C\u8F93\u5165\u6846\u7559\u7A7A\u65F6\u81EA\u52A8\u4FDD\u7559\u5DF2\u4FDD\u5B58\u7684\u503C\u3002",
    secretSaved: "\u5DF2\u4FDD\u5B58",
    secretSavedPlaceholder: "\u5DF2\u4FDD\u5B58 \xB7 \u7559\u7A7A\u4FDD\u6301\u4E0D\u53D8",
    credentialsUnavailable: "\u5BBF\u4E3B\u51ED\u636E\u670D\u52A1\u4E0D\u53EF\u7528\uFF0C\u5F53\u524D\u65E0\u6CD5\u4FDD\u5B58\u65B0\u7684\u5BC6\u94A5\u6216\u4EE4\u724C\u3002",
    keep: "\u4FDD\u7559\u5907\u4EFD\u6570\u91CF",
    interval: "\u81EA\u52A8\u540C\u6B65\u95F4\u9694\uFF08\u5206\u949F\uFF0C0 \u8868\u793A\u4EC5\u624B\u52A8\uFF09",
    intervalOff: "\u5173\u95ED",
    interval15m: "15\u5206\u949F",
    interval1h: "1\u5C0F\u65F6",
    interval6h: "6\u5C0F\u65F6",
    interval24h: "24\u5C0F\u65F6",
    saveRemote: "\u4FDD\u5B58\u76EE\u6807",
    clearRemote: "\u79FB\u9664\u76EE\u6807",
    confirmClearRemote: "\u786E\u8BA4\u79FB\u9664",
    unsavedChanges: "\u6709\u672A\u4FDD\u5B58\u66F4\u6539",
    testRemote: "\u6D4B\u8BD5\u8FDE\u63A5",
    pushRemote: "\u7ACB\u5373\u5907\u4EFD",
    pullLatestRemote: "\u62C9\u53D6\u6700\u65B0\u9884\u89C8",
    listRemote: "\u5237\u65B0\u5907\u4EFD\u5217\u8868",
    downloadRemote: "\u4E0B\u8F7D",
    previewRemote: "\u9884\u89C8\u6062\u590D",
    deleteRemote: "\u5220\u9664",
    confirmDeleteRemote: "\u786E\u8BA4\u5220\u9664",
    cancelRemote: "\u53D6\u6D88",
    noBackups: "\u4E91\u7AEF\u6682\u65E0\u5907\u4EFD\u8BB0\u5F55\u3002",
    noMatchingBackups: "\u6CA1\u6709\u5339\u914D\u5F53\u524D\u7B5B\u9009\u6761\u4EF6\u7684\u5907\u4EFD\u3002",
    remoteSearchPlaceholder: "\u6309\u65E5\u671F\u6216\u6587\u4EF6\u540D\u7B5B\u9009\u5907\u4EFD\u2026",
    remoteLatestBadge: "\u6700\u65B0",
    remoteSaved: "\u76EE\u6807\u5DF2\u4FDD\u5B58\u3002",
    remoteCleared: "\u8FDC\u7A0B\u76EE\u6807\u5DF2\u79FB\u9664\u3002",
    remotePassed: "\u4E91\u7AEF\u76EE\u6807\u8FDE\u63A5\u9A8C\u8BC1\u901A\u8FC7\u3002",
    remotePushed: "\u5907\u4EFD\u5DF2\u4E0A\u4F20\u5E76\u901A\u8FC7 SHA-256 \u56DE\u8BFB\u6821\u9A8C\u3002",
    remoteDeleted: "\u8FDC\u7AEF\u5907\u4EFD\u5DF2\u5220\u9664\u3002",
    remoteBusy: "\u6B63\u5728\u6267\u884C\u4E91\u7AEF\u64CD\u4F5C\u2026",
    remoteNever: "\u5C1A\u672A\u6267\u884C\u8FC7\u540C\u6B65\u3002",
    remoteLast: "\u6700\u8FD1\u540C\u6B65",
    remoteNext: "\u4E0B\u6B21\u81EA\u52A8\u540C\u6B65",
    remoteManual: "\u4EC5\u624B\u52A8\u540C\u6B65",
    remoteFailed: "\u6700\u8FD1\u4E00\u6B21\u540C\u6B65\u5931\u8D25",
    remoteRetentionFailed: "\u65B0\u5907\u4EFD\u5DF2\u901A\u8FC7\u6821\u9A8C\uFF0C\u4F46\u672A\u80FD\u6E05\u7406\u5168\u90E8\u8FC7\u671F\u5907\u4EFD\u3002",
    remoteComponents: "\u8FDC\u7A0B\u5907\u4EFD\u5185\u5BB9",
    remoteUnconfigured: "\u8BF7\u5728\u4E0B\u65B9\u9009\u62E9\u540C\u6B65\u670D\u52A1\u5546\u5E76\u4FDD\u5B58\u76EE\u6807\u914D\u7F6E\uFF0C\u4EE5\u542F\u7528\u4E91\u7AEF\u540C\u6B65\u3002",
    remotePreviewHint: "\u201C\u9884\u89C8\u6062\u590D\u201D\u5C06\u6309\u300C\u672C\u5730\u5907\u4EFD\u4E0E\u6062\u590D\u300D\u4E2D\u52FE\u9009\u7684\u5907\u4EFD\u8303\u56F4\u751F\u6210\u6062\u590D\u9884\u89C8\u3002",
    remoteBackupsTitle: "\u4E91\u7AEF\u5907\u4EFD\u5386\u53F2"
  }
};
var API = "/api/local-user-data.remote.";
var GITHUB_DEFAULT_ENDPOINT = "https://api.github.com";
var INTERVAL_PRESETS = [
  { minutes: 0, key: "intervalOff" },
  { minutes: 15, key: "interval15m" },
  { minutes: 60, key: "interval1h" },
  { minutes: 360, key: "interval6h" },
  { minutes: 1440, key: "interval24h" }
];
var h2 = import_react2.default.createElement;
function defaultConfig(kind = "github") {
  return {
    kind,
    githubMode: "releases",
    endpoint: kind === "github" ? GITHUB_DEFAULT_ENDPOINT : "",
    repo: "",
    branch: "main",
    prefix: "dsh-backups",
    bucket: "",
    region: "us-east-1",
    forcePathStyle: false,
    keep: 20,
    intervalMs: 0,
    components: ["profile", "settings"]
  };
}
function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
function parseBackupDate(name) {
  const match = /^dsh-user-data-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})\.(\d{3})Z-/.exec(name);
  if (!match) return null;
  const date = /* @__PURE__ */ new Date(`${match[1]}T${match[2]}:${match[3]}:${match[4]}.${match[5]}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}
function targetSummary(config) {
  if (!config) return "";
  if (config.kind === "github") {
    return config.githubMode === "releases" ? `${config.repo} \xB7 Release: ${config.prefix}` : `${config.repo}@${config.branch} / ${config.prefix}`;
  }
  if (config.kind === "s3") return `${config.bucket} / ${config.prefix}`;
  try {
    return `${new URL(config.endpoint).host} / ${config.prefix}`;
  } catch {
    return `${config.endpoint} / ${config.prefix}`;
  }
}
function isDirty(draft, saved, secrets) {
  if (Object.values(secrets).some((value) => typeof value === "string" && value.length > 0)) return true;
  if (!saved) return Boolean(draft.kind !== "github" && draft.endpoint || draft.repo || draft.bucket);
  if (draft.kind !== saved.kind) return true;
  const baseKeys = ["endpoint", "prefix", "keep", "intervalMs"];
  const providerKeys = draft.kind === "github" ? ["githubMode", "repo", "branch"] : draft.kind === "s3" ? ["bucket", "region"] : [];
  for (const key of [...baseKeys, ...providerKeys]) {
    if ((draft[key] ?? "") !== (saved[key] ?? "")) return true;
  }
  if (draft.kind === "s3" && Boolean(draft.forcePathStyle) !== Boolean(saved.forcePathStyle)) return true;
  const a = [...draft.components ?? []].sort().join(",");
  const b = [...saved.components ?? []].sort().join(",");
  return a !== b;
}
function RemoteSection({ t, disabled, canPreview = true, parameters, onPreview, onBusy, onStatusChange }) {
  const [status, setStatus] = (0, import_react2.useState)(null);
  const [config, setConfig] = (0, import_react2.useState)(() => defaultConfig("github"));
  const [keepInput, setKeepInput] = (0, import_react2.useState)("20");
  const [intervalInput, setIntervalInput] = (0, import_react2.useState)("0");
  const [secrets, setSecrets] = (0, import_react2.useState)({});
  const [detailsOpen, setDetailsOpen] = (0, import_react2.useState)(false);
  const [items, setItems] = (0, import_react2.useState)(null);
  const [search, setSearch] = (0, import_react2.useState)("");
  const [deleting, setDeleting] = (0, import_react2.useState)(null);
  const [clearing, setClearing] = (0, import_react2.useState)(false);
  const [busy, setBusy] = (0, import_react2.useState)(false);
  const [message, setMessage] = (0, import_react2.useState)(null);
  const [error, setError] = (0, import_react2.useState)(null);
  const controller = (0, import_react2.useRef)(null);
  const download = (0, import_react2.useRef)(null);
  const syncStatus = (value) => {
    setStatus(value);
    onStatusChange?.(value);
  };
  const call = async (action2, signal, body) => {
    const response = await fetch(API + action2, { signal, credentials: "same-origin", ...body === void 0 ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } });
    if (response.headers.get("content-type")?.startsWith("application/zip") && response.ok) return response.blob();
    let result = null;
    try {
      result = await response.json();
    } catch {
    }
    if (!response.ok) throw new Error(result?.error ?? `HTTP ${response.status}`);
    return result;
  };
  const hydrate = (saved) => {
    const next = { ...defaultConfig(saved.kind), ...saved };
    setConfig(next);
    setKeepInput(String(next.keep ?? 20));
    setIntervalInput(String(Math.round((next.intervalMs ?? 0) / 6e4)));
  };
  (0, import_react2.useEffect)(() => {
    const abort = new AbortController();
    void call("status", abort.signal).then((value) => {
      if (abort.signal.aborted) return;
      syncStatus(value);
      if (value.config !== null) {
        hydrate(value.config);
        setDetailsOpen(false);
      } else {
        setDetailsOpen(true);
      }
    }).catch((failure) => {
      if (!abort.signal.aborted) setError(failure.message);
    });
    return () => {
      abort.abort();
      controller.current?.abort();
      if (download.current) URL.revokeObjectURL(download.current);
    };
  }, []);
  const run = async (task) => {
    if (controller.current !== null || disabled) return;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    onBusy(true);
    setError(null);
    setMessage(null);
    try {
      await task(abort.signal);
    } catch (failure) {
      if (!abort.signal.aborted) setError(failure.message);
    } finally {
      if (!abort.signal.aborted) {
        try {
          const value = await call("status", abort.signal);
          if (!abort.signal.aborted) syncStatus(value);
        } catch {
        }
      }
      controller.current = null;
      if (!abort.signal.aborted) {
        setBusy(false);
        onBusy(false);
      }
    }
  };
  const switchKind = (nextKind) => {
    setSecrets({});
    setConfig((prev) => ({
      ...prev,
      kind: nextKind,
      githubMode: prev.githubMode || "releases",
      endpoint: nextKind === "github" ? prev.kind === "github" && prev.endpoint ? prev.endpoint : GITHUB_DEFAULT_ENDPOINT : prev.endpoint === GITHUB_DEFAULT_ENDPOINT ? "" : prev.endpoint,
      branch: prev.branch || "main",
      region: prev.region || "us-east-1"
    }));
  };
  const field = (key, { type = "text", secret = false, labelKey = key, placeholder = "" } = {}) => {
    const savedRef = secret && Boolean(config[`${key}Ref`]);
    return h2(
      "label",
      { key, className: "local-user-data-field" },
      h2(
        "span",
        { className: "local-user-data-field-label" },
        t(labelKey),
        savedRef ? h2("span", { className: "local-user-data-pill local-user-data-pill-accent" }, t("secretSaved")) : null
      ),
      h2("input", {
        type,
        placeholder: savedRef ? t("secretSavedPlaceholder") : placeholder,
        autoComplete: secret ? "new-password" : "off",
        value: secret ? secrets[key] ?? "" : config[key] ?? "",
        onChange: (event) => secret ? setSecrets({ ...secrets, [key]: event.target.value }) : setConfig({ ...config, [key]: event.target.value })
      })
    );
  };
  const action = (key, task, needsSaved = true, extraDisabled = false) => h2(import_dsh_client_ui_primitives.Button, {
    disabled: disabled || busy || extraDisabled || needsSaved && !status?.config,
    onClick: () => void run(task)
  }, t(key));
  const dirty = isDirty(config, status?.config, secrets);
  const providerBadge = (cfg) => {
    if (!cfg) return "";
    if (cfg.kind === "github") return cfg.githubMode === "releases" ? "GitHub Releases" : "GitHub Branch";
    return cfg.kind === "s3" ? t("kindS3") : t("kindWebdav");
  };
  const ProviderIcon = status?.config?.kind === "github" ? IconGithub : status?.config?.kind === "s3" ? IconDatabase : IconServer;
  const providers = [
    { id: "github", label: "kindGithub", desc: "kindGithubDesc", icon: IconGithub },
    { id: "webdav", label: "kindWebdav", desc: "kindWebdavDesc", icon: IconServer },
    { id: "s3", label: "kindS3", desc: "kindS3Desc", icon: IconDatabase }
  ];
  const filteredItems = items === null ? null : search.trim() === "" ? items : items.filter((item) => {
    const needle = search.trim().toLowerCase();
    const date = parseBackupDate(item.name);
    return item.name.toLowerCase().includes(needle) || date && date.toLocaleString().toLowerCase().includes(needle);
  });
  return h2(
    "section",
    { className: "local-user-data-card", "aria-label": t("remote"), "aria-busy": busy },
    h2(
      "div",
      { className: "local-user-data-head-row" },
      h2(
        "div",
        { className: "local-user-data-title-line" },
        h2(IconCloudUpload),
        h2("h3", null, t("remote"))
      )
    ),
    h2("p", { className: "local-user-data-hint" }, t("remoteIntro")),
    status?.credentialsAvailable === false ? h2("p", { role: "alert", className: "local-user-data-feedback" }, h2(IconAlert), t("credentialsUnavailable")) : null,
    // ── Cloud Sync Dashboard Summary ──
    status?.config ? h2(
      "div",
      { className: "local-user-data-summary" },
      h2(
        "div",
        { className: "local-user-data-summary-row" },
        h2("span", { className: "local-user-data-pill local-user-data-pill-accent" }, h2(ProviderIcon), providerBadge(status.config)),
        h2("span", { className: "local-user-data-mono local-user-data-summary-target" }, targetSummary(status.config))
      ),
      h2(
        "div",
        { className: "local-user-data-summary-meta" },
        status.last === null ? t("remoteNever") : `${t("remoteLast")}: ${new Date(status.last.at).toLocaleString()}${status.last.success ? ` (${formatSize(status.last.bytes)})` : ` \xB7 ${t("remoteFailed")}`}`,
        " \xB7 ",
        status.nextAt === null ? t("remoteManual") : `${t("remoteNext")}: ${new Date(status.nextAt).toLocaleString()}`
      ),
      h2(
        "p",
        { className: "local-user-data-actions" },
        action("pushRemote", async (signal) => {
          await call("run", signal, { action: "push" });
          if (signal.aborted) return;
          setMessage("remotePushed");
          try {
            const list = await call("run", signal, { action: "list" });
            if (!signal.aborted) setItems(list);
          } catch {
          }
        }),
        action("pullLatestRemote", async (signal) => {
          const value = await call("run?" + parameters(), signal, { action: "preview-latest" });
          if (!signal.aborted) onPreview(value, value.sourceName ?? "latest");
        }, true, !canPreview),
        action("listRemote", async (signal) => {
          const value = await call("run", signal, { action: "list" });
          if (!signal.aborted) setItems(value);
        }),
        action("testRemote", async (signal) => {
          await call("run", signal, { action: "test" });
          if (!signal.aborted) setMessage("remotePassed");
        })
      )
    ) : h2("p", { className: "local-user-data-hint" }, t("remoteUnconfigured")),
    // ── Destination Configuration Panel ──
    h2(
      "details",
      { className: "local-user-data-destination", open: detailsOpen, onToggle: (event) => setDetailsOpen(event.currentTarget.open) },
      h2(
        "summary",
        null,
        h2("span", null, t("destination")),
        dirty ? h2("span", { className: "local-user-data-pill local-user-data-pill-warn" }, t("unsavedChanges")) : null
      ),
      h2(
        "fieldset",
        { disabled: disabled || busy },
        // Visual Provider Cards
        h2(
          "div",
          { className: "local-user-data-provider-grid", role: "radiogroup", "aria-label": t("kind") },
          ...providers.map((provider) => h2(
            "label",
            {
              key: provider.id,
              className: `local-user-data-provider-card ${config.kind === provider.id ? "is-selected" : ""}`
            },
            h2("input", {
              type: "radio",
              name: "remote-provider-kind",
              value: provider.id,
              checked: config.kind === provider.id,
              className: "local-user-data-sr-only",
              onChange: () => switchKind(provider.id)
            }),
            h2("span", { className: "local-user-data-provider-head" }, h2(provider.icon), h2("strong", null, t(provider.label))),
            h2("span", { className: "local-user-data-option-desc" }, t(provider.desc))
          ))
        ),
        config.kind === "github" ? h2(
          import_react2.default.Fragment,
          null,
          h2(
            "div",
            { className: "local-user-data-mode-grid", role: "radiogroup", "aria-label": t("githubMode") },
            h2(
              "label",
              { className: `local-user-data-mode-card ${config.githubMode === "releases" ? "is-selected" : ""}` },
              h2("input", {
                type: "radio",
                name: "github-sync-mode",
                value: "releases",
                checked: config.githubMode === "releases",
                className: "local-user-data-sr-only",
                onChange: () => setConfig((prev) => ({ ...prev, githubMode: "releases" }))
              }),
              h2("span", { className: "local-user-data-provider-head" }, h2(IconTag), h2("strong", null, t("githubModeReleases"))),
              h2("span", { className: "local-user-data-option-desc" }, t("githubModeReleasesDesc"))
            ),
            h2(
              "label",
              { className: `local-user-data-mode-card ${config.githubMode !== "releases" ? "is-selected" : ""}` },
              h2("input", {
                type: "radio",
                name: "github-sync-mode",
                value: "contents",
                checked: config.githubMode !== "releases",
                className: "local-user-data-sr-only",
                onChange: () => setConfig((prev) => ({ ...prev, githubMode: "contents" }))
              }),
              h2("span", { className: "local-user-data-provider-head" }, h2(IconBranch), h2("strong", null, t("githubModeContents"))),
              h2("span", { className: "local-user-data-option-desc" }, t("githubModeContentsDesc"))
            )
          ),
          field("repo", { placeholder: "username/dsh-backups" }),
          field("branch", { placeholder: "main" }),
          field("prefix", { labelKey: config.githubMode === "releases" ? "releaseTag" : "prefix", placeholder: "dsh-backups" }),
          field("token", { type: "password", secret: true, placeholder: "github_pat_\u2026" }),
          field("endpoint", { type: "url", labelKey: "githubEndpoint", placeholder: GITHUB_DEFAULT_ENDPOINT }),
          h2("p", { className: "local-user-data-hint" }, t("githubHint"))
        ) : config.kind === "webdav" ? h2(
          import_react2.default.Fragment,
          null,
          field("endpoint", { type: "url", placeholder: "https://dav.example.com/remote.php/dav/files/user" }),
          field("prefix", { placeholder: "dsh-backups" }),
          field("username", { type: "text", secret: true }),
          field("password", { type: "password", secret: true })
        ) : h2(
          import_react2.default.Fragment,
          null,
          field("endpoint", { type: "url", placeholder: "https://s3.amazonaws.com" }),
          field("bucket", { placeholder: "my-dsh-backups" }),
          field("region", { placeholder: "us-east-1" }),
          field("prefix", { placeholder: "dsh-backups" }),
          field("accessKey", { type: "password", secret: true }),
          field("secretKey", { type: "password", secret: true }),
          field("sessionToken", { type: "password", secret: true }),
          h2(
            "label",
            { className: "local-user-data-check" },
            h2("input", { type: "checkbox", checked: config.forcePathStyle === true, onChange: (event) => setConfig({ ...config, forcePathStyle: event.target.checked }) }),
            " ",
            t("pathStyle")
          )
        ),
        h2("p", { className: "local-user-data-hint" }, t("secretHint")),
        h2(
          "label",
          { className: "local-user-data-field" },
          h2("span", { className: "local-user-data-field-label" }, t("keep")),
          h2("input", { type: "number", min: 1, max: 1e3, value: keepInput, onChange: (event) => {
            const raw = event.target.value;
            setKeepInput(raw);
            const parsed = Number.parseInt(raw, 10);
            if (Number.isInteger(parsed)) setConfig((prev) => ({ ...prev, keep: parsed }));
          } })
        ),
        h2(
          "div",
          { className: "local-user-data-field" },
          h2(
            "label",
            { className: "local-user-data-field" },
            h2("span", { className: "local-user-data-field-label" }, t("interval")),
            h2("input", { type: "number", min: 0, max: 43200, value: intervalInput, onChange: (event) => {
              const raw = event.target.value;
              setIntervalInput(raw);
              const parsed = Number.parseInt(raw, 10);
              if (Number.isInteger(parsed) && parsed >= 0) setConfig((prev) => ({ ...prev, intervalMs: parsed * 6e4 }));
            } })
          ),
          h2("div", { className: "local-user-data-presets" }, ...INTERVAL_PRESETS.map((preset) => h2("button", {
            key: preset.minutes,
            type: "button",
            className: `local-user-data-chip ${Math.round((config.intervalMs ?? 0) / 6e4) === preset.minutes ? "is-active" : ""}`,
            onClick: () => {
              setIntervalInput(String(preset.minutes));
              setConfig((prev) => ({ ...prev, intervalMs: preset.minutes * 6e4 }));
            }
          }, t(preset.key))))
        ),
        h2(
          "fieldset",
          { className: "local-user-data-checks" },
          h2("legend", null, t("remoteComponents")),
          ...["profile", "settings", "sessions"].map((component) => h2(
            "label",
            { key: component, className: "local-user-data-check" },
            h2("input", { type: "checkbox", checked: config.components.includes(component), onChange: (event) => setConfig({ ...config, components: event.target.checked ? [...config.components, component] : config.components.filter((value) => value !== component) }) }),
            " ",
            t(component)
          ))
        )
      ),
      h2(
        "p",
        { className: "local-user-data-actions local-user-data-destination-footer" },
        action("saveRemote", async (signal) => {
          const parsedKeep = /^\d+$/.test(keepInput.trim()) ? Number.parseInt(keepInput.trim(), 10) : -1;
          const parsedInterval = /^\d+$/.test(intervalInput.trim()) ? Number.parseInt(intervalInput.trim(), 10) * 6e4 : -1;
          const payload = { ...config, keep: parsedKeep, intervalMs: parsedInterval };
          const value = await call("save", signal, { config: payload, secrets });
          if (!signal.aborted) {
            hydrate(value.config);
            setSecrets({});
            setItems(null);
            setSearch("");
            setClearing(false);
            setDetailsOpen(false);
            setMessage("remoteSaved");
          }
        }, false),
        status?.config ? clearing ? h2(
          import_react2.default.Fragment,
          null,
          action("confirmClearRemote", async (signal) => {
            await call("clear", signal, {});
            if (!signal.aborted) {
              setConfig(defaultConfig("github"));
              setKeepInput("20");
              setIntervalInput("0");
              setSecrets({});
              setItems(null);
              setSearch("");
              setClearing(false);
              setDetailsOpen(true);
              setMessage("remoteCleared");
            }
          }),
          h2(import_dsh_client_ui_primitives.Button, { disabled: disabled || busy, onClick: () => setClearing(false) }, t("cancelRemote"))
        ) : h2(import_dsh_client_ui_primitives.Button, { disabled: disabled || busy, onClick: () => setClearing(true) }, t("clearRemote")) : null
      )
    ),
    status?.last?.retentionFailed ? h2("p", { role: "status", className: "local-user-data-callout-warn" }, h2(IconAlert), t("remoteRetentionFailed")) : null,
    busy ? h2("p", { role: "status", className: "local-user-data-feedback" }, h2(IconRefresh, { className: "local-user-data-icon local-user-data-spin" }), t("remoteBusy")) : null,
    message ? h2("p", { role: "status", className: "local-user-data-feedback" }, h2(IconCheck), t(message)) : null,
    error ? h2("p", { role: "alert", className: "local-user-data-feedback" }, h2(IconAlert), `${t("failed")}: ${error}`) : null,
    // ── Cloud Backup History List ──
    items?.length === 0 ? h2("p", { className: "local-user-data-empty" }, t("noBackups")) : null,
    items !== null && items.length > 0 ? h2(
      "div",
      { className: "local-user-data-history" },
      h2(
        "div",
        { className: "local-user-data-head-row" },
        h2(
          "div",
          { className: "local-user-data-title-line" },
          h2(IconCloudDownload),
          h2("h4", null, t("remoteBackupsTitle")),
          h2("span", { className: "local-user-data-pill" }, items.length)
        ),
        items.length >= 3 || search.length > 0 ? h2(
          "div",
          { className: "local-user-data-search" },
          h2(IconSearch),
          h2("input", {
            type: "search",
            placeholder: t("remoteSearchPlaceholder"),
            value: search,
            onChange: (event) => setSearch(event.target.value)
          })
        ) : null
      ),
      h2("p", { className: "local-user-data-hint" }, t("remotePreviewHint")),
      filteredItems.length === 0 ? h2("p", { className: "local-user-data-empty" }, t("noMatchingBackups")) : h2("ul", { className: "local-user-data-remote-list" }, ...filteredItems.map((item, idx) => {
        const parsedDate = parseBackupDate(item.name);
        const isLatest = idx === 0 && search.trim() === "";
        return h2(
          "li",
          { key: item.name, className: "local-user-data-remote-item" },
          h2(
            "div",
            { className: "local-user-data-remote-meta" },
            h2(
              "div",
              { className: "local-user-data-title-line" },
              h2("span", { className: "local-user-data-remote-title" }, parsedDate ? parsedDate.toLocaleString() : item.name, ` \xB7 ${formatSize(item.bytes)}`),
              isLatest ? h2("span", { className: "local-user-data-pill local-user-data-pill-accent" }, t("remoteLatestBadge")) : null
            ),
            parsedDate ? h2("span", { className: "local-user-data-remote-sub local-user-data-mono" }, item.name) : null
          ),
          h2(
            "div",
            { className: "local-user-data-actions" },
            action("previewRemote", async (signal) => {
              const value = await call("run?" + parameters(), signal, { action: "preview", name: item.name });
              if (!signal.aborted) onPreview(value, item.name);
            }, true, !canPreview),
            action("downloadRemote", async (signal) => {
              const blob = await call("run", signal, { action: "download", name: item.name });
              if (signal.aborted) return;
              if (download.current) URL.revokeObjectURL(download.current);
              download.current = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = download.current;
              link.download = item.name;
              document.body.append(link);
              link.click();
              link.remove();
            }),
            deleting === item.name ? h2(
              import_react2.default.Fragment,
              null,
              action("confirmDeleteRemote", async (signal) => {
                await call("run", signal, { action: "delete", name: item.name });
                if (!signal.aborted) {
                  setDeleting(null);
                  setItems(items.filter((value) => value.name !== item.name));
                  setMessage("remoteDeleted");
                }
              }),
              h2(import_dsh_client_ui_primitives.Button, { disabled: disabled || busy, onClick: () => setDeleting(null) }, t("cancelRemote"))
            ) : h2(import_dsh_client_ui_primitives.Button, { disabled: disabled || busy, onClick: () => setDeleting(item.name) }, t("deleteRemote"))
          )
        );
      }))
    ) : null
  );
}

// src/browser-preferences-client.js
var import_react3 = __toESM(require("react"), 1);
var import_dsh_client_ui_primitives2 = require("@deepseek-ai/dsh-client-ui-primitives");

// src/browser-preferences.js
var VIEW = "dsh-claude-style.session-browser-view";
var PROJECTS = "dsh-claude-style.session-browser-projects";
var preferenceFileLimit = 256 * 1024;
function validatePreferences(data) {
  if (data === null || typeof data !== "object" || Array.isArray(data) || Object.keys(data).length !== 3 || data.version !== 1 || !["attention", "projects", "all"].includes(data.view) || !Array.isArray(data.projects) || data.projects.length > 256 || data.projects.some((id) => typeof id !== "string" || id.length === 0 || id.length > 200) || new Set(data.projects).size !== data.projects.length) throw new Error("Invalid sidebar preferences");
  return { version: 1, view: data.view, projects: [...data.projects] };
}
function snapshot(storage) {
  return [storage.getItem(VIEW), storage.getItem(PROJECTS)];
}
function exportPreferences(storage) {
  const [view, projects] = snapshot(storage);
  return validatePreferences({ version: 1, view: view ?? "attention", projects: JSON.parse(projects ?? "[]") });
}
function previewPreferences(storage, data) {
  const next = validatePreferences(data);
  const before = snapshot(storage);
  let used = false;
  return {
    view: next.view,
    count: next.projects.length,
    apply() {
      if (used) throw new Error("Sidebar preference preview has expired");
      used = true;
      if (snapshot(storage).some((value, index) => value !== before[index])) throw new Error("Sidebar preferences changed after preview");
      storage.setItem(PROJECTS, JSON.stringify(next.projects));
      try {
        storage.setItem(VIEW, next.view);
      } catch (error) {
        try {
          if (before[1] === null) storage.removeItem(PROJECTS);
          else storage.setItem(PROJECTS, before[1]);
        } catch (recoveryError) {
          throw new AggregateError([error, recoveryError], "Sidebar preferences may have been partially restored");
        }
        throw error;
      }
    }
  };
}

// src/browser-preferences-client.js
var browserCopy = {
  en: {
    browserPreferences: "Browser sidebar preferences",
    browserScope: "This separate JSON file contains only the sidebar view and selected project identifiers. It does not include other browser storage or go to a remote destination.",
    browserExport: "Download sidebar preferences",
    browserFile: "Choose sidebar preferences JSON",
    browserDropHint: "Drop a sidebar preferences .json file here, or click to browse",
    browserApply: "Restore sidebar preferences",
    browserRestored: "Sidebar preferences restored. Reload this page to use them.",
    browserInvalid: "Could not read or validate the sidebar preferences file.",
    browserChanged: "Could not restore the preferences. Check current storage and preview again.",
    browserSaveFailed: "Could not export the current sidebar preferences.",
    browserProjects: "Selected projects",
    browserAttention: "Attention",
    browserAll: "All",
    browserProjectsView: "Projects"
  },
  zh: {
    browserPreferences: "\u6D4F\u89C8\u5668\u4FA7\u680F\u504F\u597D",
    browserScope: "\u6B64\u72EC\u7ACB JSON \u6587\u4EF6\u53EA\u5305\u542B\u4FA7\u680F\u89C6\u56FE\u548C\u6240\u9009\u9879\u76EE\u6807\u8BC6\uFF0C\u4E0D\u5305\u542B\u5176\u4ED6\u6D4F\u89C8\u5668\u6570\u636E\uFF0C\u4E5F\u4E0D\u4F1A\u4E0A\u4F20\u5230\u4E91\u7AEF\u4F4D\u7F6E\u3002",
    browserExport: "\u4E0B\u8F7D\u4FA7\u680F\u504F\u597D",
    browserFile: "\u9009\u62E9\u4FA7\u680F\u504F\u597D JSON \u6587\u4EF6",
    browserDropHint: "\u5C06\u4FA7\u680F\u504F\u597D .json \u6587\u4EF6\u62D6\u5230\u6B64\u5904\uFF0C\u6216\u70B9\u51FB\u9009\u62E9\u6587\u4EF6",
    browserApply: "\u6062\u590D\u4FA7\u680F\u504F\u597D",
    browserRestored: "\u4FA7\u680F\u504F\u597D\u5DF2\u6062\u590D\u3002\u5237\u65B0\u6B64\u9875\u9762\u540E\u751F\u6548\u3002",
    browserInvalid: "\u65E0\u6CD5\u8BFB\u53D6\u6216\u9A8C\u8BC1\u4FA7\u680F\u504F\u597D\u6587\u4EF6\u3002",
    browserChanged: "\u65E0\u6CD5\u6062\u590D\u4FA7\u680F\u504F\u597D\uFF0C\u8BF7\u68C0\u67E5\u5F53\u524D\u5B58\u50A8\u5E76\u91CD\u65B0\u9884\u89C8\u3002",
    browserSaveFailed: "\u65E0\u6CD5\u5BFC\u51FA\u5F53\u524D\u4FA7\u680F\u504F\u597D\u3002",
    browserProjects: "\u6240\u9009\u9879\u76EE\u6570",
    browserAttention: "\u5173\u6CE8",
    browserAll: "\u5168\u90E8",
    browserProjectsView: "\u9879\u76EE"
  }
};
var viewCopy = { attention: "browserAttention", all: "browserAll", projects: "browserProjectsView" };
function BrowserPreferencesSection({ t }) {
  const [plan, setPlan] = (0, import_react3.useState)(null);
  const [notice, setNotice] = (0, import_react3.useState)(null);
  const [dragging, setDragging] = (0, import_react3.useState)(false);
  const generation = (0, import_react3.useRef)(0);
  const h3 = import_react3.default.createElement;
  const download = () => {
    try {
      const bytes = JSON.stringify(exportPreferences(localStorage), null, 2);
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/json" }));
      try {
        const link = document.createElement("a");
        link.href = url;
        link.download = "dsh-sidebar-preferences.json";
        link.click();
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
      }
      setNotice(null);
    } catch {
      setNotice("browserSaveFailed");
    }
  };
  const inspectFile = async (file) => {
    const reading = ++generation.current;
    setPlan(null);
    setNotice(null);
    if (file === void 0) return;
    try {
      if (file.size > preferenceFileLimit) throw new Error("Sidebar preference file exceeds the size limit");
      const data = JSON.parse(await file.text());
      if (reading === generation.current) setPlan(previewPreferences(localStorage, data));
    } catch {
      if (reading === generation.current) setNotice("browserInvalid");
    }
  };
  const choose = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    await inspectFile(file);
  };
  return h3(
    "section",
    { className: "local-user-data-card", "aria-label": t("browserPreferences") },
    h3("div", { className: "local-user-data-title-line" }, h3(IconSidebar), h3("h3", null, t("browserPreferences"))),
    h3("p", { className: "local-user-data-hint" }, t("browserScope")),
    h3("p", { className: "local-user-data-actions" }, h3(import_dsh_client_ui_primitives2.Button, { onClick: download }, t("browserExport"))),
    h3(
      "label",
      {
        className: `local-user-data-dropzone ${dragging ? "is-dragging" : ""}`,
        onDragOver: (event) => {
          event.preventDefault();
          setDragging(true);
        },
        onDragLeave: () => setDragging(false),
        onDrop: (event) => {
          event.preventDefault();
          setDragging(false);
          void inspectFile(event.dataTransfer?.files?.[0]);
        }
      },
      h3("span", { className: "local-user-data-sr-only" }, t("browserFile")),
      h3("input", { type: "file", accept: ".json,application/json", className: "local-user-data-file-hidden", onChange: choose }),
      h3(IconFile),
      h3("span", { className: "local-user-data-dropzone-text" }, t("browserDropHint"))
    ),
    plan === null ? null : h3(
      "div",
      { className: "local-user-data-summary" },
      h3("p", null, t(viewCopy[plan.view]), " \xB7 ", t("browserProjects"), ": ", h3("strong", null, plan.count.toLocaleString())),
      h3(
        "p",
        { className: "local-user-data-actions" },
        h3(import_dsh_client_ui_primitives2.Button, { onClick: () => {
          setPlan(null);
          try {
            plan.apply();
            setNotice("browserRestored");
          } catch {
            setNotice("browserChanged");
          }
        } }, t("browserApply")),
        h3(import_dsh_client_ui_primitives2.Button, { onClick: () => setPlan(null) }, t("cancelRemote"))
      )
    ),
    notice === null ? null : h3(
      "p",
      { role: notice === "browserRestored" ? "status" : "alert", className: "local-user-data-feedback" },
      h3(notice === "browserRestored" ? IconCheck : IconAlert),
      t(notice)
    )
  );
}

// src/client.js
var API2 = "/api/local-user-data.";
var copy = {
  en: {
    nav: "Data management",
    intro: "Back up your profile, sync verified copies to GitHub, WebDAV, or S3, and roll back any restore safely.",
    profileBadge: "Profile",
    tabLocal: "Local & Recovery",
    tabRemote: "Cloud Sync",
    tabBrowser: "Sidebar Preferences",
    cloudStatusOff: "Cloud sync off",
    cloudStatusOk: "Cloud ready",
    cloudStatusErr: "Last sync failed",
    metricProfile: "Config files",
    metricSettings: "Settings sections",
    metricSessions: "Idle sessions",
    metricActiveSuffix: "active",
    metricRecoveries: "Recovery snapshots",
    backup: "Create local backup",
    restore: "Restore from local backup",
    selection: "Backup and restore scope",
    restoreIntro: "Drop a ZIP backup here or choose a file, review exact diffs, then apply the one-time plan.",
    dropzoneHint: "Drop a .zip backup here, or click to browse",
    dropzoneSelected: "Selected archive",
    clearFile: "Clear",
    profile: "Profile configuration",
    profileHint: "package.json, cordis.patch.yml, pnpm-lock.yaml (secrets redacted)",
    settings: "Settings",
    settingsHint: "User overrides across settings sections (secrets redacted)",
    sessions: "Sessions",
    sessionsHint: "Inactive sessions (running sessions are skipped automatically)",
    credentials: "Credentials (not encrypted)",
    credentialsHint: ".credentials.yaml \u2014 requires explicit confirmation",
    credentialWarning: "I understand that exported credentials and recovery copies are not encrypted.",
    export: "Download ZIP backup",
    exported: "Backup download started.",
    exportedSkipped: "Backup downloaded (skipped running sessions:",
    file: "Choose a ZIP backup",
    preview: "Preview restore",
    apply: "Apply this preview",
    applyRollback: "Confirm rollback",
    discardPreview: "Discard preview",
    dismiss: "Dismiss",
    previewSource: "Source",
    archiveDigest: "SHA-256",
    archiveOrigin: "Origin profile",
    archiveCreated: "Created",
    archiveContains: "Archive includes",
    archiveSkippedSessions: "Skipped active sessions at export",
    previewExpired: "This preview has expired. Generate a new preview before applying.",
    changes: "Restore preview",
    rollbackChanges: "Rollback preview",
    complete: "Restore completed. Keep the recovery snapshot until you have verified the result.",
    partial: "Restore did not complete. Review the per-file results and recovery snapshot before continuing.",
    restartRequired: "Restart the host to reload the files that were changed.",
    failed: "Operation failed",
    retry: "Retry",
    working: "Loading workspace\u2026",
    unavailable: "The data management service is unavailable.",
    review: "Review every file, size delta, settings namespace, and warning before applying. Profile changes require a restart.",
    result: "Operation results",
    empty: "No archive selected",
    tooLarge: "ZIP backup exceeds 64 MiB.",
    fileName: "File",
    action: "Change",
    bytes: "Size delta",
    namespace: "Settings section",
    recovery: "Recovery snapshot path",
    written: "Restored",
    deletedItem: "Removed",
    failedItem: "Failed",
    skipped: "Skipped",
    create: "Create",
    replace: "Replace",
    deleteAction: "Remove",
    planExpiry: "Expires at",
    settingsChanged: "Settings namespaces",
    settingsKeys: "keys",
    noChanges: "Select at least one component.",
    warningPartial: "Original files and settings are saved privately before replacement. A restore can complete only in part.",
    warningExecutable: "Profile configuration can execute code after a restart. Import only backups you trust.",
    warningCredentials: "This archive and its recovery snapshot contain credentials without encryption.",
    warningProfileSecrets: "Masked profile values keep their current target values. Sequences with masked values are kept as a whole. Missing target values prevent this preview.",
    recoveryVault: "Local recovery snapshots",
    recoveryVaultIntro: "Before every restore or rollback, original files and settings are captured privately so you can safely roll back or clean them up once verified.",
    recoveryEmpty: "No recovery snapshots yet. Snapshots appear automatically after your first restore.",
    recoveryFiles: "files",
    recoverySettings: "settings",
    recoveryRollback: "Preview rollback",
    recoveryDelete: "Clean up",
    recoveryConfirmDelete: "Confirm delete",
    recoveryDeleted: "Recovery snapshot deleted.",
    recoveryCredBadge: "Contains unencrypted credentials",
    recoveryKindRollback: "Rollback backup",
    recoveryKindRestore: "Pre-restore backup",
    ...browserCopy.en,
    ...remoteCopy.en
  },
  zh: {
    nav: "\u6570\u636E\u7BA1\u7406",
    intro: "\u672C\u5730\u4E00\u952E\u6253\u5305\u5907\u4EFD\uFF0C\u652F\u6301 GitHub / WebDAV / S3 \u4E91\u7AEF\u6821\u9A8C\u540C\u6B65\uFF0C\u6BCF\u6B21\u6062\u590D\u524D\u9010\u9879\u9884\u89C8\u5E76\u7559\u5B58\u53EF\u56DE\u6EDA\u5FEB\u7167\u3002",
    profileBadge: "\u5F53\u524D\u914D\u7F6E",
    tabLocal: "\u672C\u5730\u5907\u4EFD\u4E0E\u6062\u590D",
    tabRemote: "\u4E91\u7AEF\u540C\u6B65",
    tabBrowser: "\u4FA7\u680F\u504F\u597D",
    cloudStatusOff: "\u672A\u914D\u7F6E\u4E91\u540C\u6B65",
    cloudStatusOk: "\u4E91\u540C\u6B65\u5C31\u7EEA",
    cloudStatusErr: "\u4E0A\u6B21\u540C\u6B65\u5F02\u5E38",
    metricProfile: "\u914D\u7F6E\u6587\u4EF6",
    metricSettings: "\u8BBE\u7F6E\u5206\u533A",
    metricSessions: "\u7A7A\u95F2\u4F1A\u8BDD",
    metricActiveSuffix: "\u8FD0\u884C\u4E2D",
    metricRecoveries: "\u53EF\u56DE\u6EDA\u5FEB\u7167",
    backup: "\u521B\u5EFA\u672C\u5730\u5907\u4EFD",
    restore: "\u4ECE\u672C\u5730\u5907\u4EFD\u6062\u590D",
    selection: "\u5907\u4EFD\u4E0E\u6062\u590D\u8303\u56F4",
    restoreIntro: "\u62D6\u5165\u6216\u9009\u62E9 ZIP \u5907\u4EFD\u5305\uFF0C\u9010\u9879\u6838\u5BF9\u5DEE\u5F02\u540E\u518D\u5E94\u7528\u4E00\u6B21\u6027\u6062\u590D\u8BA1\u5212\u3002",
    dropzoneHint: "\u5C06 .zip \u5907\u4EFD\u62D6\u5230\u6B64\u5904\uFF0C\u6216\u70B9\u51FB\u9009\u62E9\u6587\u4EF6",
    dropzoneSelected: "\u5DF2\u9009\u62E9\u5F52\u6863",
    clearFile: "\u6E05\u9664",
    profile: "\u914D\u7F6E\u6587\u4EF6",
    profileHint: "package.json\u3001cordis.patch.yml\u3001pnpm-lock.yaml\uFF08\u81EA\u52A8\u8131\u654F\uFF09",
    settings: "\u8BBE\u7F6E",
    settingsHint: "\u5404\u8BBE\u7F6E\u5206\u533A\u7684\u7528\u6237\u8986\u76D6\u9879\uFF08\u81EA\u52A8\u8131\u654F\uFF09",
    sessions: "\u4F1A\u8BDD",
    sessionsHint: "\u975E\u8FD0\u884C\u4E2D\u7684\u4F1A\u8BDD\u8BB0\u5F55\uFF08\u8FD0\u884C\u4E2D\u7684\u4F1A\u8BDD\u81EA\u52A8\u8DF3\u8FC7\uFF09",
    credentials: "\u51ED\u636E\uFF08\u672A\u52A0\u5BC6\uFF09",
    credentialsHint: ".credentials.yaml \u2014 \u9700\u663E\u5F0F\u786E\u8BA4",
    credentialWarning: "\u6211\u7406\u89E3\u5BFC\u51FA\u7684\u51ED\u636E\u548C\u6062\u590D\u5FEB\u7167\u5747\u672A\u7ECF\u52A0\u5BC6\u3002",
    export: "\u4E0B\u8F7D ZIP \u5907\u4EFD",
    exported: "\u5DF2\u5F00\u59CB\u4E0B\u8F7D\u5907\u4EFD\u5F52\u6863\u3002",
    exportedSkipped: "\u5DF2\u5F00\u59CB\u4E0B\u8F7D\u5907\u4EFD\uFF08\u81EA\u52A8\u8DF3\u8FC7\u8FD0\u884C\u4E2D\u4F1A\u8BDD\u6570\uFF1A",
    file: "\u9009\u62E9 ZIP \u5907\u4EFD",
    preview: "\u9884\u89C8\u6062\u590D",
    apply: "\u5E94\u7528\u6B64\u6B21\u9884\u89C8",
    applyRollback: "\u786E\u8BA4\u56DE\u6EDA",
    discardPreview: "\u53D6\u6D88\u9884\u89C8",
    dismiss: "\u5173\u95ED",
    previewSource: "\u6765\u6E90",
    archiveDigest: "SHA-256",
    archiveOrigin: "\u6765\u6E90\u914D\u7F6E",
    archiveCreated: "\u6253\u5305\u65F6\u95F4",
    archiveContains: "\u5F52\u6863\u5305\u542B",
    archiveSkippedSessions: "\u6253\u5305\u65F6\u8DF3\u8FC7\u8FD0\u884C\u4E2D\u4F1A\u8BDD",
    previewExpired: "\u6B64\u6B21\u9884\u89C8\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u751F\u6210\u9884\u89C8\u540E\u518D\u5E94\u7528\u3002",
    changes: "\u6062\u590D\u9884\u89C8",
    rollbackChanges: "\u5FEB\u7167\u56DE\u6EDA\u9884\u89C8",
    complete: "\u6062\u590D\u5DF2\u5B8C\u6210\u3002\u786E\u8BA4\u73AF\u5883\u6B63\u5E38\u524D\u8BF7\u4FDD\u7559\u672C\u5730\u6062\u590D\u5FEB\u7167\u3002",
    partial: "\u6062\u590D\u672A\u5168\u90E8\u5B8C\u6210\u3002\u8BF7\u5148\u68C0\u67E5\u9010\u9879\u7ED3\u679C\u548C\u6062\u590D\u5FEB\u7167\uFF0C\u518D\u8FDB\u884C\u5176\u4ED6\u64CD\u4F5C\u3002",
    restartRequired: "\u8BF7\u91CD\u542F\u5BBF\u4E3B\uFF0C\u4EE5\u91CD\u65B0\u52A0\u8F7D\u5DF2\u53D8\u66F4\u7684\u6587\u4EF6\u3002",
    failed: "\u64CD\u4F5C\u5931\u8D25",
    retry: "\u91CD\u8BD5",
    working: "\u6B63\u5728\u52A0\u8F7D\u5DE5\u4F5C\u53F0\u2026",
    unavailable: "\u6570\u636E\u7BA1\u7406\u670D\u52A1\u5F53\u524D\u4E0D\u53EF\u7528\u3002",
    review: "\u8BF7\u6838\u5BF9\u9010\u6587\u4EF6\u53D8\u66F4\u3001\u4F53\u79EF\u53D8\u5316\u3001\u8BBE\u7F6E\u547D\u540D\u7A7A\u95F4\u4E0E\u98CE\u9669\u63D0\u793A\u540E\u518D\u5E94\u7528\u3002\u914D\u7F6E\u6587\u4EF6\u53D8\u66F4\u9700\u91CD\u542F\u751F\u6548\u3002",
    result: "\u64CD\u4F5C\u7ED3\u679C",
    empty: "\u5C1A\u672A\u9009\u62E9\u5F52\u6863",
    tooLarge: "ZIP \u5907\u4EFD\u8D85\u8FC7 64 MiB\u3002",
    fileName: "\u6587\u4EF6",
    action: "\u53D8\u66F4",
    bytes: "\u4F53\u79EF\u53D8\u5316",
    namespace: "\u8BBE\u7F6E\u5206\u533A",
    recovery: "\u6062\u590D\u5FEB\u7167\u76EE\u5F55",
    written: "\u5DF2\u6062\u590D",
    deletedItem: "\u5DF2\u79FB\u9664",
    failedItem: "\u5931\u8D25",
    skipped: "\u5DF2\u8DF3\u8FC7",
    create: "\u65B0\u5EFA",
    replace: "\u66FF\u6362",
    deleteAction: "\u79FB\u9664",
    planExpiry: "\u5931\u6548\u65F6\u95F4",
    settingsChanged: "\u5F85\u6062\u590D\u8BBE\u7F6E\u5206\u533A",
    settingsKeys: "\u9879\u914D\u7F6E",
    noChanges: "\u8BF7\u81F3\u5C11\u9009\u62E9\u4E00\u9879\u5185\u5BB9\u3002",
    warningPartial: "\u66FF\u6362\u524D\u4F1A\u79C1\u5BC6\u7559\u5B58\u539F\u59CB\u6587\u4EF6\u4E0E\u8BBE\u7F6E\u5FEB\u7167\uFF1B\u6062\u590D\u53EF\u80FD\u4EC5\u5B8C\u6210\u90E8\u5206\u5185\u5BB9\u3002",
    warningExecutable: "\u914D\u7F6E\u6587\u4EF6\u53EF\u5728\u91CD\u542F\u540E\u6267\u884C\u4EE3\u7801\u3002\u8BF7\u4EC5\u5BFC\u5165\u4F60\u4FE1\u4EFB\u7684\u5907\u4EFD\u3002",
    warningCredentials: "\u6B64\u6B21\u5F52\u6863\u53CA\u5176\u6062\u590D\u5FEB\u7167\u5305\u542B\u672A\u7ECF\u52A0\u5BC6\u7684\u51ED\u636E\u3002",
    warningProfileSecrets: "\u8131\u654F\u914D\u7F6E\u503C\u4FDD\u7559\u76EE\u6807\u673A\u5668\u5F53\u524D\u503C\uFF1B\u542B\u8131\u654F\u503C\u7684\u6570\u7EC4\u6574\u4F53\u4FDD\u7559\u3002\u76EE\u6807\u7F3A\u5C11\u76F8\u5E94\u503C\u65F6\u65E0\u6CD5\u751F\u6210\u9884\u89C8\u3002",
    recoveryVault: "\u672C\u5730\u6062\u590D\u5FEB\u7167\uFF08\u56DE\u6EDA\u4FDD\u9669\u7BB1\uFF09",
    recoveryVaultIntro: "\u6BCF\u6B21\u5E94\u7528\u6062\u590D\u6216\u56DE\u6EDA\u524D\u90FD\u4F1A\u79C1\u5BC6\u7559\u5B58\u539F\u59CB\u6587\u4EF6\u4E0E\u8BBE\u7F6E\uFF0C\u53EF\u4E00\u952E\u751F\u6210\u56DE\u6EDA\u9884\u89C8\uFF0C\u786E\u8BA4\u65E0\u8BEF\u540E\u4E5F\u53EF\u5B89\u5168\u6E05\u7406\u3002",
    recoveryEmpty: "\u6682\u65E0\u6062\u590D\u5FEB\u7167\u3002\u6267\u884C\u9996\u6B21\u6062\u590D\u540E\u5C06\u81EA\u52A8\u5728\u6B64\u8BB0\u5F55\u56DE\u6EDA\u70B9\u3002",
    recoveryFiles: "\u4E2A\u6587\u4EF6",
    recoverySettings: "\u4E2A\u8BBE\u7F6E\u5206\u533A",
    recoveryRollback: "\u56DE\u6EDA\u9884\u89C8",
    recoveryDelete: "\u6E05\u7406\u5FEB\u7167",
    recoveryConfirmDelete: "\u786E\u8BA4\u6E05\u7406",
    recoveryDeleted: "\u5DF2\u6E05\u7406\u6307\u5B9A\u6062\u590D\u5FEB\u7167\u3002",
    recoveryCredBadge: "\u542B\u672A\u52A0\u5BC6\u51ED\u636E",
    recoveryKindRollback: "\u56DE\u6EDA\u524D\u7559\u5B58",
    recoveryKindRestore: "\u6062\u590D\u524D\u7559\u5B58",
    ...browserCopy.zh,
    ...remoteCopy.zh
  }
};
var inject = ["slots", "locale"];
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
async function responseOf(response) {
  let result = null;
  try {
    result = await response.json();
  } catch {
  }
  if (!response.ok && result?.complete === void 0) throw new Error(result?.error ?? `HTTP ${response.status}`);
  return result;
}
var request = (action, options) => fetch(API2 + action, { credentials: "same-origin", ...options }).then(responseOf);
function DataSection({ t }) {
  const [activeTab, setActiveTab] = (0, import_react4.useState)("local");
  const [components, setComponents] = (0, import_react4.useState)(["profile", "settings"]);
  const [confirmed, setConfirmed] = (0, import_react4.useState)(false);
  const [file, setFile] = (0, import_react4.useState)(null);
  const [dragging, setDragging] = (0, import_react4.useState)(false);
  const [plan, setPlan] = (0, import_react4.useState)(null);
  const [planSource, setPlanSource] = (0, import_react4.useState)(null);
  const [planExpired, setPlanExpired] = (0, import_react4.useState)(false);
  const [result, setResult] = (0, import_react4.useState)(null);
  const [notice, setNotice] = (0, import_react4.useState)(null);
  const [error, setError] = (0, import_react4.useState)(null);
  const [busy, setBusy] = (0, import_react4.useState)(false);
  const [remoteBusy, setRemoteBusy] = (0, import_react4.useState)(false);
  const [remoteStatus, setRemoteStatus] = (0, import_react4.useState)(null);
  const [deletingRecovery, setDeletingRecovery] = (0, import_react4.useState)(null);
  const [context, setContext] = (0, import_react4.useState)(null);
  const controller = (0, import_react4.useRef)(null);
  const mounted = (0, import_react4.useRef)(true);
  const download = (0, import_react4.useRef)(null);
  const previewRef = (0, import_react4.useRef)(null);
  const fileInputRef = (0, import_react4.useRef)(null);
  const refreshContext = async (signal) => {
    const value = await request("context", signal ? { signal } : void 0);
    if (mounted.current && !signal?.aborted) setContext(value);
  };
  (0, import_react4.useEffect)(() => {
    const abort = new AbortController();
    mounted.current = true;
    void refreshContext(abort.signal).catch((failure) => {
      if (!abort.signal.aborted) setError(failure.message);
    });
    return () => {
      mounted.current = false;
      abort.abort();
      controller.current?.abort();
      if (download.current !== null) URL.revokeObjectURL(download.current);
    };
  }, []);
  (0, import_react4.useEffect)(() => {
    if (plan === null) {
      setPlanExpired(false);
      return;
    }
    const remaining = plan.expiresAt - Date.now();
    if (remaining <= 0) {
      setPlanExpired(true);
      return;
    }
    setPlanExpired(false);
    const timer = window.setTimeout(() => setPlanExpired(true), remaining);
    return () => window.clearTimeout(timer);
  }, [plan]);
  const showPreview = (value, source) => {
    setPlan(value);
    setPlanSource(source);
    setResult(null);
    setError(null);
    setNotice(null);
    window.setTimeout(() => previewRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" }), 0);
  };
  const run = async (task) => {
    if (controller.current !== null || remoteBusy) return;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setError(null);
    setNotice(null);
    setResult(null);
    try {
      await task(abort.signal);
    } catch (failure) {
      if (mounted.current && !abort.signal.aborted) setError(failure.message);
    } finally {
      controller.current = null;
      if (mounted.current) setBusy(false);
    }
  };
  const parameters = (extra = {}) => new URLSearchParams({
    components: components.join(","),
    credentialsConfirmed: String(confirmed),
    ...extra
  }).toString();
  const selectionValid = components.length > 0 && (!components.includes("credentials") || confirmed);
  const disabled = busy || remoteBusy || context === null || !selectionValid;
  const h3 = import_react4.default.createElement;
  const choose = (value) => {
    setPlan(null);
    setPlanSource(null);
    setResult(null);
    setComponents(value);
  };
  const pickFile = (selected) => {
    setFile(selected ?? null);
    setPlan(null);
    setPlanSource(null);
    setResult(null);
    setError(null);
  };
  const stats = context?.stats ?? null;
  const recoveries = context?.recoveries ?? [];
  const optionMeta = {
    profile: { icon: IconFile, hint: "profileHint", count: stats ? `${stats.profileFiles}` : null },
    settings: { icon: IconSliders, hint: "settingsHint", count: stats ? `${stats.settingsSections}` : null },
    sessions: { icon: IconChat, hint: "sessionsHint", count: stats ? stats.activeSessions > 0 ? `${stats.inactiveSessions} / ${stats.activeSessions} ${t("metricActiveSuffix")}` : `${stats.inactiveSessions}` : null },
    credentials: { icon: IconLock, hint: "credentialsHint", count: stats ? stats.hasCredentials ? "1" : "0" : null }
  };
  const cloudTone = !remoteStatus?.config ? "idle" : remoteStatus.last?.success === false ? "err" : "ok";
  const cloudLabel = !remoteStatus?.config ? t("cloudStatusOff") : remoteStatus.last?.success === false ? t("cloudStatusErr") : `${remoteStatus.config.kind === "github" ? "GitHub" : remoteStatus.config.kind === "s3" ? "S3" : "WebDAV"} \xB7 ${t("cloudStatusOk")}`;
  const sizeDelta = (item) => {
    if (item.action === "delete") return `${formatBytes(item.beforeBytes ?? 0)} \u2192 0 B`;
    if (item.action === "replace" && Number.isFinite(item.beforeBytes)) return `${formatBytes(item.beforeBytes)} \u2192 ${formatBytes(item.bytes)}`;
    return formatBytes(item.bytes);
  };
  const actionLabel = (act) => act === "delete" ? t("deleteAction") : t(act);
  const actionClass = (act) => act === "create" ? "local-user-data-pill local-user-data-pill-accent" : act === "delete" ? "local-user-data-pill local-user-data-pill-warn" : "local-user-data-pill";
  return h3(
    "section",
    { className: "local-user-data", "aria-busy": busy || remoteBusy },
    // ── Vault Status Header ──
    h3(
      "header",
      { className: "local-user-data-hero" },
      h3(
        "div",
        { className: "local-user-data-head-row" },
        h3(
          "div",
          { className: "local-user-data-title-wrap" },
          h3("span", { className: "local-user-data-hero-icon" }, h3(IconShield)),
          h3(
            "div",
            { className: "local-user-data-head" },
            h3(
              "div",
              { className: "local-user-data-title-line" },
              h3("h2", null, t("nav")),
              context ? h3("span", { className: "local-user-data-badge" }, `${t("profileBadge")}: ${context.profile}`) : null
            ),
            h3("p", { className: "local-user-data-intro" }, t("intro"))
          )
        ),
        h3(
          "button",
          {
            type: "button",
            className: `local-user-data-status-pill is-${cloudTone}`,
            onClick: () => setActiveTab("remote")
          },
          h3("span", { className: `local-user-data-dot is-${cloudTone}` }),
          h3("span", null, cloudLabel)
        )
      ),
      stats ? h3(
        "div",
        { className: "local-user-data-metrics" },
        h3(
          "div",
          { className: "local-user-data-metric" },
          h3("span", { className: "local-user-data-metric-label" }, h3(IconFile), t("metricProfile")),
          h3("strong", { className: "local-user-data-metric-value" }, stats.profileFiles)
        ),
        h3(
          "div",
          { className: "local-user-data-metric" },
          h3("span", { className: "local-user-data-metric-label" }, h3(IconSliders), t("metricSettings")),
          h3("strong", { className: "local-user-data-metric-value" }, stats.settingsSections)
        ),
        h3(
          "div",
          { className: "local-user-data-metric" },
          h3("span", { className: "local-user-data-metric-label" }, h3(IconChat), t("metricSessions")),
          h3(
            "strong",
            { className: "local-user-data-metric-value" },
            stats.inactiveSessions,
            stats.activeSessions > 0 ? h3("span", { className: "local-user-data-metric-sub" }, ` (+${stats.activeSessions} ${t("metricActiveSuffix")})`) : null
          )
        ),
        h3(
          "div",
          { className: "local-user-data-metric" },
          h3("span", { className: "local-user-data-metric-label" }, h3(IconHistory), t("metricRecoveries")),
          h3("strong", { className: "local-user-data-metric-value" }, stats.recoveryCount)
        )
      ) : null
    ),
    // ── Segmented Workspace Navigation ──
    h3(
      "div",
      {
        className: "local-user-data-tabs",
        role: "tablist",
        "aria-label": t("nav"),
        onKeyDown: (event) => {
          const order = ["local", "remote", "browser"];
          const current = order.indexOf(activeTab);
          if (event.key === "ArrowRight") {
            event.preventDefault();
            setActiveTab(order[(current + 1) % order.length]);
          } else if (event.key === "ArrowLeft") {
            event.preventDefault();
            setActiveTab(order[(current - 1 + order.length) % order.length]);
          }
        }
      },
      h3(
        "button",
        {
          id: "lud-tab-local",
          type: "button",
          role: "tab",
          "aria-selected": activeTab === "local",
          "aria-controls": "lud-panel-local",
          className: "local-user-data-tab",
          onClick: () => setActiveTab("local")
        },
        h3(IconShield),
        h3("span", null, t("tabLocal")),
        recoveries.length > 0 ? h3("span", { className: "local-user-data-tab-count" }, recoveries.length) : null
      ),
      h3(
        "button",
        {
          id: "lud-tab-remote",
          type: "button",
          role: "tab",
          "aria-selected": activeTab === "remote",
          "aria-controls": "lud-panel-remote",
          className: "local-user-data-tab",
          onClick: () => setActiveTab("remote")
        },
        h3(IconCloud),
        h3("span", null, t("tabRemote")),
        h3("span", { className: `local-user-data-dot is-${cloudTone}` })
      ),
      h3("button", {
        id: "lud-tab-browser",
        type: "button",
        role: "tab",
        "aria-selected": activeTab === "browser",
        "aria-controls": "lud-panel-browser",
        className: "local-user-data-tab",
        onClick: () => setActiveTab("browser")
      }, h3(IconSidebar), h3("span", null, t("tabBrowser")))
    ),
    // ── Global Feedback Banners ──
    context === null && error === null ? h3("p", { role: "status", className: "local-user-data-feedback" }, h3(IconRefresh, { className: "local-user-data-icon local-user-data-spin" }), t("working")) : null,
    notice === null ? null : h3("p", { role: "status", className: "local-user-data-feedback" }, h3(IconCheck), typeof notice === "string" && notice.startsWith("raw:") ? notice.slice(4) : t(notice)),
    error === null ? null : h3(
      "div",
      { role: "alert", className: "local-user-data-feedback local-user-data-head-row" },
      h3("span", { className: "local-user-data-title-line" }, h3(IconAlert), `${t("failed")}: ${error}`),
      context === null ? h3(import_dsh_client_ui_primitives3.Button, { onClick: () => {
        setError(null);
        void refreshContext().catch((failure) => {
          if (mounted.current) setError(failure.message);
        });
      } }, t("retry")) : null
    ),
    // ── Global Pinned Restore / Rollback Preview Panel (always visible across tabs) ──
    plan === null ? null : h3(
      "section",
      { ref: previewRef, className: "local-user-data-card local-user-data-preview", "aria-label": t(plan.kind === "rollback" ? "rollbackChanges" : "changes") },
      h3(
        "div",
        { className: "local-user-data-head-row" },
        h3(
          "div",
          { className: "local-user-data-title-line" },
          h3(plan.kind === "rollback" ? IconHistory : IconShield),
          h3("h3", null, t(plan.kind === "rollback" ? "rollbackChanges" : "changes")),
          plan.kind === "rollback" ? h3("span", { className: "local-user-data-pill local-user-data-pill-accent" }, t("recoveryRollback")) : null
        ),
        h3("span", { className: "local-user-data-badge" }, `${t("planExpiry")}: ${new Date(plan.expiresAt).toLocaleTimeString()}`)
      ),
      h3(
        "div",
        { className: "local-user-data-provenance" },
        planSource ? h3("span", null, `${t("previewSource")}: `, h3("strong", { className: "local-user-data-mono" }, planSource)) : null,
        plan.archiveMeta?.profile ? h3("span", null, `${t("archiveOrigin")}: `, h3("strong", null, plan.archiveMeta.profile)) : null,
        plan.archiveMeta?.createdAt ? h3("span", null, `${t("archiveCreated")}: ${new Date(plan.archiveMeta.createdAt).toLocaleString()}`) : null,
        plan.archiveMeta?.components?.length ? h3("span", null, `${t("archiveContains")}: ${plan.archiveMeta.components.map((c) => t(c)).join(" \xB7 ")}`) : null,
        plan.archiveDigest ? h3("span", null, `${t("archiveDigest")}: `, h3("code", { className: "local-user-data-mono" }, plan.archiveDigest.slice(0, 12))) : null,
        plan.archiveMeta?.skippedActiveSessions > 0 ? h3("span", null, `${t("archiveSkippedSessions")}: ${plan.archiveMeta.skippedActiveSessions}`) : null
      ),
      h3("p", { className: "local-user-data-hint" }, t("review")),
      planExpired ? h3("p", { role: "alert", className: "local-user-data-feedback" }, h3(IconAlert), t("previewExpired")) : null,
      h3("ul", { className: "local-user-data-warnings" }, ...(plan.warningCodes ?? []).map((key) => h3("li", { key }, t(key)))),
      plan.files.length === 0 ? null : h3(
        "div",
        { className: "local-user-data-scroll" },
        h3(
          "table",
          { className: "local-user-data-table" },
          h3("thead", null, h3("tr", null, ...["fileName", "action", "bytes"].map((key) => h3("th", { key, scope: "col" }, t(key))))),
          h3("tbody", null, ...plan.files.map((item) => h3(
            "tr",
            { key: item.name },
            h3("td", { className: "local-user-data-mono" }, item.name),
            h3("td", null, h3("span", { className: actionClass(item.action) }, actionLabel(item.action))),
            h3("td", null, sizeDelta(item))
          )))
        )
      ),
      plan.settings.length === 0 ? null : h3(
        "div",
        { className: "local-user-data-settings-preview" },
        h3("h4", null, t("settingsChanged")),
        h3("div", { className: "local-user-data-chips" }, ...plan.settings.map((item) => h3(
          "span",
          { key: item.namespace, className: "local-user-data-badge local-user-data-mono" },
          item.namespace,
          item.keyCount !== void 0 ? ` (${item.keyCount} ${t("settingsKeys")})` : ""
        )))
      ),
      h3(
        "p",
        { className: "local-user-data-actions" },
        h3(import_dsh_client_ui_primitives3.Button, { disabled: (plan.kind === "rollback" ? busy || remoteBusy || context === null : disabled) || planExpired, onClick: () => void run(async (signal) => {
          const id = plan.planId;
          setPlan(null);
          setPlanSource(null);
          const value = await request("apply", { method: "POST", signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ planId: id }) });
          if (!signal.aborted) {
            setResult(value);
            await refreshContext(signal).catch(() => {
            });
          }
        }) }, t(plan.kind === "rollback" ? "applyRollback" : "apply")),
        h3(import_dsh_client_ui_primitives3.Button, { disabled: busy || remoteBusy, onClick: () => {
          setPlan(null);
          setPlanSource(null);
        } }, t("discardPreview"))
      )
    ),
    // ── Global Pinned Operation Result Panel ──
    result === null ? null : h3(
      "section",
      { className: "local-user-data-card", "aria-label": t("result") },
      h3(
        "div",
        { className: "local-user-data-head-row" },
        h3("h3", null, t("result")),
        h3(import_dsh_client_ui_primitives3.Button, { onClick: () => setResult(null) }, t("dismiss"))
      ),
      h3(
        "p",
        { role: result.complete ? "status" : "alert", className: "local-user-data-feedback" },
        h3(result.complete ? IconCheck : IconAlert),
        t(result.complete ? "complete" : "partial")
      ),
      result.restartRequired ? h3("p", { className: "local-user-data-callout-warn" }, h3(IconAlert), t("restartRequired")) : null,
      ...[result.files, result.settings].filter((group) => group && (group.recovery || group.error || group.skipped || group.results?.length > 0)).map((group, index) => h3(
        "div",
        { key: index, className: "local-user-data-result-group" },
        group.recovery ? h3("p", { className: "local-user-data-path" }, t("recovery") + ": ", h3("span", { className: "local-user-data-mono" }, group.recovery)) : null,
        group.error ? h3("p", { role: "alert" }, group.error) : null,
        group.skipped ? h3("p", { className: "local-user-data-hint" }, t("skipped")) : null,
        group.results?.length > 0 ? h3("ul", null, ...group.results.map((item, itemIndex) => h3(
          "li",
          { key: itemIndex },
          h3("span", { className: "local-user-data-mono" }, item.name ?? item.namespace),
          ": ",
          t(item.status === "written" ? "written" : item.status === "deleted" ? "deletedItem" : "failedItem"),
          item.error ? ` \xB7 ${item.error}` : ""
        ))) : null
      ))
    ),
    // ── Tab 1: Local Backup, Restore & Recovery Vault ──
    h3(
      "div",
      { id: "lud-panel-local", role: "tabpanel", "aria-labelledby": "lud-tab-local", className: "local-user-data-panel", hidden: activeTab !== "local" },
      h3(
        "section",
        { className: "local-user-data-card" },
        h3(
          "div",
          { className: "local-user-data-head-row" },
          h3("h3", null, t("selection")),
          h3("span", { className: "local-user-data-hint" }, components.length > 0 ? components.map((c) => t(c)).join(" \xB7 ") : t("noChanges"))
        ),
        h3(
          "fieldset",
          { disabled: busy || remoteBusy },
          ...["profile", "settings", "sessions", "credentials"].map((component) => {
            const meta = optionMeta[component];
            return h3(
              "label",
              { key: component, className: "local-user-data-option" },
              h3("input", {
                type: "checkbox",
                checked: components.includes(component),
                disabled: context !== null && !context.components.includes(component),
                onChange: (event) => choose(event.target.checked ? [...components, component] : components.filter((value) => value !== component))
              }),
              h3(
                "span",
                { className: "local-user-data-option-body" },
                h3(
                  "span",
                  { className: "local-user-data-option-head" },
                  h3(meta.icon),
                  h3("span", { className: "local-user-data-option-title" }, t(component)),
                  meta.count !== null ? h3("span", { className: "local-user-data-pill" }, meta.count) : null
                ),
                h3("span", { className: "local-user-data-option-desc" }, t(meta.hint))
              )
            );
          }),
          components.includes("credentials") ? h3(
            "label",
            { className: "local-user-data-option local-user-data-option-wide local-user-data-option-warn" },
            h3("input", { type: "checkbox", checked: confirmed, onChange: (event) => {
              setConfirmed(event.target.checked);
              setPlan(null);
              setPlanSource(null);
            } }),
            h3("span", { className: "local-user-data-option-head" }, h3(IconAlert), h3("span", null, t("credentialWarning")))
          ) : null
        )
      ),
      h3(
        "div",
        { className: "local-user-data-grid-two" },
        h3(
          "section",
          { className: "local-user-data-card" },
          h3("div", { className: "local-user-data-title-line" }, h3(IconDownload), h3("h3", null, t("backup"))),
          h3("p", { className: "local-user-data-hint" }, components.length > 0 ? components.map((c) => t(c)).join(" \xB7 ") : t("noChanges")),
          h3("p", { className: "local-user-data-actions local-user-data-push-bottom" }, h3(import_dsh_client_ui_primitives3.Button, { disabled, onClick: () => void run(async (signal) => {
            const response = await fetch(API2 + "export?" + parameters(), { signal, credentials: "same-origin" });
            if (!response.ok) {
              await responseOf(response);
              return;
            }
            const skipped = Number(response.headers.get("x-dsh-skipped-active-sessions") ?? 0);
            const blob = await response.blob();
            if (signal.aborted) return;
            if (download.current !== null) URL.revokeObjectURL(download.current);
            const url = URL.createObjectURL(blob);
            download.current = url;
            const link = document.createElement("a");
            link.href = url;
            link.download = "dsh-user-data-" + (/* @__PURE__ */ new Date()).toISOString().replaceAll(":", "-") + ".zip";
            document.body.append(link);
            link.click();
            link.remove();
            setNotice(skipped > 0 ? `raw:${t("exportedSkipped")} ${skipped})` : "exported");
          }) }, t("export")))
        ),
        h3(
          "section",
          { className: "local-user-data-card" },
          h3("div", { className: "local-user-data-title-line" }, h3(IconUpload), h3("h3", null, t("restore"))),
          h3("p", { className: "local-user-data-hint" }, t("restoreIntro")),
          h3(
            "label",
            {
              className: `local-user-data-dropzone ${dragging ? "is-dragging" : ""} ${file ? "has-file" : ""}`,
              onDragOver: (event) => {
                event.preventDefault();
                if (!busy && !remoteBusy) setDragging(true);
              },
              onDragLeave: () => setDragging(false),
              onDrop: (event) => {
                event.preventDefault();
                setDragging(false);
                if (busy || remoteBusy) return;
                const dropped = event.dataTransfer?.files?.[0];
                if (dropped) pickFile(dropped);
              }
            },
            h3("span", { className: "local-user-data-sr-only" }, t("file")),
            h3("input", {
              ref: fileInputRef,
              type: "file",
              accept: ".zip,application/zip",
              disabled: busy || remoteBusy,
              className: "local-user-data-file-hidden",
              onChange: (event) => pickFile(event.target.files?.[0] ?? null)
            }),
            h3(IconFile),
            h3(
              "span",
              { className: "local-user-data-dropzone-text" },
              file ? `${file.name} (${formatBytes(file.size)})` : t("dropzoneHint")
            )
          ),
          h3(
            "p",
            { className: "local-user-data-actions" },
            h3(import_dsh_client_ui_primitives3.Button, { disabled: disabled || file === null, onClick: () => void run(async (signal) => {
              setPlan(null);
              setPlanSource(null);
              if (file.size > 64 * 1024 * 1024) throw new Error(t("tooLarge"));
              const bytes = await file.arrayBuffer();
              if (signal.aborted) return;
              const value = await request("preview?" + parameters({ source: file.name }), { method: "POST", body: bytes, signal, headers: { "content-type": "application/zip" } });
              if (!signal.aborted) showPreview(value, file.name);
            }) }, t("preview")),
            file ? h3(import_dsh_client_ui_primitives3.Button, { disabled: busy || remoteBusy, onClick: () => {
              pickFile(null);
              if (fileInputRef.current) fileInputRef.current.value = "";
            } }, t("clearFile")) : null
          )
        )
      ),
      // ── Local Recovery Snapshots Vault ──
      h3(
        "section",
        { className: "local-user-data-card", "aria-label": t("recoveryVault") },
        h3(
          "div",
          { className: "local-user-data-head-row" },
          h3(
            "div",
            { className: "local-user-data-title-line" },
            h3(IconHistory),
            h3("h3", null, t("recoveryVault")),
            recoveries.length > 0 ? h3("span", { className: "local-user-data-pill" }, recoveries.length) : null
          )
        ),
        h3("p", { className: "local-user-data-hint" }, t("recoveryVaultIntro")),
        recoveries.length === 0 ? h3("p", { className: "local-user-data-empty" }, t("recoveryEmpty")) : h3("ul", { className: "local-user-data-remote-list" }, ...recoveries.map((snap) => h3(
          "li",
          { key: snap.operationId, className: "local-user-data-remote-item" },
          h3(
            "div",
            { className: "local-user-data-remote-meta" },
            h3(
              "div",
              { className: "local-user-data-title-line" },
              h3("span", { className: "local-user-data-remote-title" }, new Date(snap.createdAt).toLocaleString()),
              h3("span", { className: "local-user-data-pill" }, t(snap.kind === "rollback" ? "recoveryKindRollback" : "recoveryKindRestore")),
              snap.hasCredentials ? h3("span", { className: "local-user-data-pill local-user-data-pill-warn" }, t("recoveryCredBadge")) : null
            ),
            h3(
              "span",
              { className: "local-user-data-remote-sub" },
              `${snap.fileCount} ${t("recoveryFiles")} \xB7 ${snap.settingsCount} ${t("recoverySettings")}`,
              snap.source ? ` \xB7 ${snap.source}` : ""
            )
          ),
          h3(
            "div",
            { className: "local-user-data-actions" },
            h3(import_dsh_client_ui_primitives3.Button, { disabled: busy || remoteBusy || context === null, onClick: () => void run(async (signal) => {
              const value = await request("recovery.preview", { method: "POST", signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ operationId: snap.operationId }) });
              if (!signal.aborted) showPreview(value, snap.source ?? snap.operationId.slice(0, 8));
            }) }, t("recoveryRollback")),
            deletingRecovery === snap.operationId ? h3(
              import_react4.default.Fragment,
              null,
              h3(import_dsh_client_ui_primitives3.Button, { disabled: busy || remoteBusy, onClick: () => void run(async (signal) => {
                await request("recovery.delete", { method: "POST", signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ operationId: snap.operationId }) });
                if (!signal.aborted) {
                  setDeletingRecovery(null);
                  setNotice("recoveryDeleted");
                  await refreshContext(signal);
                }
              }) }, t("recoveryConfirmDelete")),
              h3(import_dsh_client_ui_primitives3.Button, { disabled: busy || remoteBusy, onClick: () => setDeletingRecovery(null) }, t("cancelRemote"))
            ) : h3(import_dsh_client_ui_primitives3.Button, { disabled: busy || remoteBusy, onClick: () => setDeletingRecovery(snap.operationId) }, t("recoveryDelete"))
          )
        )))
      )
    ),
    // ── Tab 2: Cloud Sync (kept mounted to hydrate status & preserve draft) ──
    h3(
      "div",
      { id: "lud-panel-remote", role: "tabpanel", "aria-labelledby": "lud-tab-remote", className: "local-user-data-panel", hidden: activeTab !== "remote" },
      h3(RemoteSection, {
        t,
        disabled: busy || context === null,
        canPreview: selectionValid,
        parameters,
        onBusy: setRemoteBusy,
        onStatusChange: setRemoteStatus,
        onPreview: (value, source) => showPreview(value, source)
      })
    ),
    // ── Tab 3: Browser Sidebar Preferences ──
    h3(
      "div",
      { id: "lud-panel-browser", role: "tabpanel", "aria-labelledby": "lud-tab-browser", className: "local-user-data-panel", hidden: activeTab !== "browser" },
      h3(BrowserPreferencesSection, { t })
    )
  );
}
function apply(ctx) {
  const locale = "local.userData";
  const t = ctx.locale.bind(locale);
  ctx.effect(() => {
    const element = document.createElement("style");
    element.textContent = client_default;
    document.head.append(element);
    return () => element.remove();
  });
  ctx.effect(() => ctx.locale.register(locale, copy));
  ctx.slots.inject("settings.section", () => ctx.slots.register({
    name: "settings.section",
    id: "local-user-data",
    order: 42,
    label: () => t("nav"),
    locale
  }, DataSection));
}
return module.exports; } });
