import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
function loader(overrides = {}) {
  const cache = new Map();
  function load(relative) {
    const file = path.resolve(relative);
    if (cache.has(file)) return cache.get(file).exports;
    const evaluated = { exports: {} };
    cache.set(file, evaluated);
    const { outputText } = ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
    });
    const localRequire = name => {
      if (Object.hasOwn(overrides, name)) return overrides[name];
      if (name === "server-only") return {};
      if (name.endsWith(".module.css")) return { __esModule: true, default: new Proxy({}, { get: (_, key) => String(key) }) };
      if (name.startsWith("@/") || name.startsWith(".")) {
        const base = name.startsWith("@/") ? path.resolve(name.slice(2)) : path.resolve(path.dirname(file), name);
        return load(base + (fs.existsSync(base + ".ts") ? ".ts" : ".tsx"));
      }
      return require(name);
    };
    vm.runInThisContext(`(function(require,module,exports){${outputText}\n})`, { filename: file })(localRequire, evaluated, evaluated.exports);
    return evaluated.exports;
  }
  return load;
}

const admin = { id: "11111111-1111-4111-8111-111111111111", email: "admin@example.invalid", user_metadata: { full_name: "Admin", picture: "https://lh3.googleusercontent.com/admin" }, identities: [] };
const identity = { userId: admin.id, name: "Saved Admin", avatarUrl: "https://example.invalid/admin.webp" };
const nodes = root => !root || typeof root !== "object" ? [] : Array.isArray(root) ? root.flatMap(nodes) : [root, ...nodes(root.props?.children)];

test("the admin profile page verifies admin access before loading the owner's identity", async () => {
  const calls = [];
  let allowed = true;
  const load = loader({
    "@/lib/auth/admin": { getCurrentAdmin: async () => { calls.push("authorize"); if (!allowed) throw new Error("FORBIDDEN"); return { user: admin, role: "admin" }; } },
    "@/lib/account/current-profile": { getCurrentProfileIdentity: async () => { calls.push("identity"); return identity; } },
    "@/components/account/profile-identity-form": { __esModule: true, default: "profile-form" },
  });
  const Page = load("app/(admin)/admin/profile/page.tsx").default;
  const tree = await Page();
  const form = nodes(tree).find(node => node.type === "profile-form");
  assert.deepEqual(form.props, { name: identity.name, avatarUrl: identity.avatarUrl, googleUrl: admin.user_metadata.picture, variant: "admin" });
  assert.deepEqual(calls, ["authorize", "identity"]);
  allowed = false; calls.length = 0;
  await assert.rejects(Page(), /FORBIDDEN/);
  assert.deepEqual(calls, ["authorize"], "Do not load private profile details before checking administrator access");
});

test("the admin's own form offers photo upload, crop and Google photo without seller profile fields", () => {
  const Form = loader({
    "@/app/(store)/account/identity-actions": { saveProfileIdentity: async () => ({ success: true }) },
  })("components/account/profile-identity-form.tsx").default;
  const markup = renderToStaticMarkup(React.createElement(Form, { name: identity.name, avatarUrl: identity.avatarUrl, googleUrl: admin.user_metadata.picture, variant: "admin" }));
  assert.match(markup, /Photo and display name/);
  assert.match(markup, /Change photo/);
  assert.match(markup, /type="file" accept="image\/jpeg,image\/png,image\/webp"/);
  assert.match(markup, /Use Google photo/);
  assert.match(markup, /Display name/);
  assert.match(markup, /Save profile/);
  assert.doesNotMatch(markup, /Shop name|Save seller profile/);
});

test("admin header and sidebar avatars open the profile editor and show the shared saved photo", () => {
  const load = loader({
    "@/components/navigation/navigation-link": { __esModule: true, default: "a" },
    "next/navigation": { usePathname: () => "/admin/profile" },
  });
  const { ProfileProvider } = load("components/account/profile-provider.tsx");
  const Avatar = load("components/admin/admin-shell/admin-avatar.tsx").default;
  const Navigation = load("components/admin/admin-shell/admin-navigation.tsx").default;
  const avatar = renderToStaticMarkup(React.createElement(ProfileProvider, { identity }, React.createElement(Avatar, { name: "Stale Name" })));
  assert.match(avatar, /href="\/admin\/profile"/);
  assert.match(avatar, /Edit admin profile for Saved Admin/);
  assert.match(avatar, /src="https:\/\/example.invalid\/admin.webp"/);
  assert.doesNotMatch(avatar, /Stale Name/);
  const navigation = renderToStaticMarkup(React.createElement(Navigation));
  assert.match(navigation, /href="\/admin\/profile" aria-current="page"/);
  assert.match(navigation, /Your profile/);
});
