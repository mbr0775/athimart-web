import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const compiled = ts.transpileModule(fs.readFileSync("lib/legal/privacy-contact.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function contact(email) {
  const module = { exports: {} };
  vm.runInNewContext(compiled, {
    module,
    exports: module.exports,
    process: { env: { ATHIMART_PRIVACY_EMAIL: email } },
    require: name => {
      assert.equal(name, "server-only");
      return {};
    },
  });
  return module.exports.getPrivacyContact();
}

test("public deletion contact remains available without deployment configuration", () => {
  assert.equal(contact(undefined), "tokilotech@gmail.com");
  assert.equal(contact("   "), "tokilotech@gmail.com");
});

test("deployment can replace the public contact with a monitored mailbox", () => {
  assert.equal(contact(" privacy@example.com "), "privacy@example.com");
});

test("invalid deployment contact fails instead of publishing an unusable channel", () => {
  assert.throws(() => contact("invalid address"), /valid monitored email/);
});
