import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const compiled = ts.transpileModule(fs.readFileSync("lib/legal/analytics-consent.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function consentStore({ stored = null, blocked = false } = {}) {
  const module = { exports: {} };
  const events = [];
  const cookies = [];
  const window = {
    location: { hostname: "www.athimart.com" },
    localStorage: {
      getItem: () => stored,
      setItem: (_, value) => { if (blocked) throw new Error("Storage blocked"); stored = value; },
      removeItem: () => { stored = null; },
    },
    dispatchEvent: event => events.push(event.type),
  };
  const document = {
    get cookie() { return "_ga=test; _ga_EXAMPLE=test; session=keep; athimart=keep"; },
    set cookie(value) { cookies.push(value); },
  };
  vm.runInNewContext(compiled, { module, exports: module.exports, window, document, Event });
  return { api: module.exports, window, cookies, events, storedValue: () => stored };
}

test("missing, corrupted, outdated and future consent never enables analytics", () => {
  const { api } = consentStore();
  for (const raw of [null, "broken", "{}", JSON.stringify({version: 2, choice: "accepted", savedAt: 1000}),
    JSON.stringify({version: 1, choice: "accepted", savedAt: 2000})]) {
    assert.equal(api.parseAnalyticsConsent(raw, 1000), null);
  }
  const saved = JSON.stringify({ version: 1, choice: "accepted", savedAt: 1000 });
  assert.equal(api.parseAnalyticsConsent(saved, 1000 + api.CONSENT_LIFETIME), null);
  assert.equal(api.parseAnalyticsConsent(saved, 1001), "accepted");
});

test("a remembered rejection stays rejected across page loads", () => {
  const saved = JSON.stringify({version: 1, choice: "rejected", savedAt: Date.now()});
  assert.equal(consentStore({stored: saved}).api.readAnalyticsConsent(), "rejected");
});

test("storage failure cannot restore earlier consent after an opt-out", () => {
  const saved = JSON.stringify({version: 1, choice: "accepted", savedAt: Date.now()});
  const {api, events, storedValue} = consentStore({stored: saved, blocked: true});
  assert.equal(api.readAnalyticsConsent(), "accepted");
  assert.equal(api.saveAnalyticsConsent("rejected"), false);
  assert.equal(api.readAnalyticsConsent(), "rejected");
  assert.equal(storedValue(), null, "old acceptance must not reappear on the next page load");
  assert.deepEqual(events, [api.CONSENT_EVENT]);
});

test("successful choices notify the current page and can be changed", () => {
  const {api, events} = consentStore();
  assert.equal(api.saveAnalyticsConsent("accepted"), true);
  assert.equal(api.readAnalyticsConsent(), "accepted");
  assert.equal(api.saveAnalyticsConsent("rejected"), true);
  assert.equal(api.readAnalyticsConsent(), "rejected");
  assert.equal(events.length, 2);
});

test("withdrawal disables the configured tag and clears analytics cookies without deleting sign-in cookies", () => {
  const {api, window, cookies} = consentStore();
  api.disableAnalytics("G-EXAMPLE", true);
  api.clearAnalyticsCookies();
  assert.equal(window["ga-disable-G-EXAMPLE"], true);
  assert.ok(cookies.some(value => value.startsWith("_ga=") && value.includes("domain=athimart.com")));
  assert.ok(cookies.every(value => value.startsWith("_ga=") || value.startsWith("_ga_EXAMPLE=")));
});
