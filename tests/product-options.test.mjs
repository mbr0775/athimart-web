import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PGlite } from "@electric-sql/pglite";

const require = createRequire(import.meta.url);
function loader(overrides = {}) {
  const cache = new Map();
  function load(relative) {
    const file = path.resolve(relative);
    if (cache.has(file)) return cache.get(file).exports;
    const evaluatedModule = { exports: {} };
    cache.set(file, evaluatedModule);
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
    vm.runInThisContext(`(function(require,module,exports){${outputText}\n})`, { filename: file })(localRequire, evaluatedModule, evaluatedModule.exports);
    return evaluatedModule.exports;
  }
  return load;
}

test("option lists include searchable countries and locations and deduplicate saved colours", () => {
  const { importCountries, importOrigins, mergeOptionValues, optionValuesFromAttributes } = loader()("lib/products/product-option-values.ts");
  assert.equal(importCountries.length, 249);
  for (const country of ["United Arab Emirates", "Sri Lanka", "India", "Saudi Arabia"]) assert(importCountries.includes(country));
  assert(importOrigins.includes("Dubai, UAE"));
  assert.deepEqual(mergeOptionValues(["Navy", " Dusty   Pink "], ["navy", "Dusty Pink", "Sage"]), ["Dusty Pink", "Navy", "Sage"]);
  assert.deepEqual(optionValuesFromAttributes({ variant_options: { colour: " Custom shade " } }, "colour"), ["Custom shade"]);
  assert.deepEqual(optionValuesFromAttributes({ country_code: "LK" }, "import_country"), []);
});

test("searchable selector searches, selects by keyboard, clears and preserves custom form values", () => {
  const states = [], refs = [];
  let stateIndex = 0, refIndex = 0, chosen = "";
  const hooks = { ...React,
    useState(initial) { const index = stateIndex++; if (!(index in states)) states[index] = initial; return [states[index], next => { states[index] = typeof next === "function" ? next(states[index]) : next; }]; },
    useRef(initial) { const index = refIndex++; return refs[index] ??= { current: initial }; },
  };
  const Select = loader({ react: hooks })("components/products/searchable-select.tsx").default;
  const props = { id: "colours", name: "testColour", options: ["Black", "Dusty Pink", "Navy"], maxLength: 48, onValueChange: value => { chosen = value; } };
  const render = () => { stateIndex = 0; refIndex = 0; return Select(props); };
  const nodes = root => !root || typeof root !== "object" ? [] : Array.isArray(root) ? root.flatMap(nodes) : [root, ...nodes(root.props?.children)];
  const input = tree => nodes(tree).find(node => node.type === "input");
  const key = (tree, value) => input(tree).props.onKeyDown({ key: value, nativeEvent: {}, preventDefault() {} });
  let tree = render(); input(tree).props.onFocus();
  tree = render(); input(tree).props.onChange({ target: { value: "dus" } });
  tree = render();
  assert.deepEqual(nodes(tree).filter(node => node.props?.role === "option").map(node => node.props.children[0].props.children), ["Dusty Pink"]);
  // Custom typed values remain valid; arrow selection chooses the saved match.
  key(tree, "ArrowUp"); tree = render(); key(tree, "Enter"); tree = render();
  assert.equal(chosen, "Dusty Pink");
  assert.equal(input(tree).props["aria-expanded"], false);
  assert.equal(input(tree).props.name, "testColour");
  assert.equal(input(tree).props.value, "Dusty Pink");
  nodes(tree).find(node => node.type === "button" && node.props["aria-label"] === "Clear selection").props.onClick();
  tree = render(); assert.equal(input(tree).props.value, "");
  input(tree).props.onChange({ target: { value: "Ocean Mist" } }); tree = render(); key(tree, "Enter");
  assert.equal(chosen, "Ocean Mist");
  assert.equal(input(render()).props["aria-expanded"], false);
});

test("both import controls retain saved custom values and optional/error semantics", () => {
  const load = loader();
  const Country = load("components/products/fashion-country-field.tsx").default;
  const Abaya = load("components/products/abaya-detail-fields.tsx").default;
  const attributes = { "Import country": "Custom import country", "Imported from": "Custom location" };
  const country = renderToStaticMarkup(React.createElement(Country, { attributes, errors: { importCountry: "Check country" } }));
  assert.match(country, /role="combobox"/); assert.match(country, /name="importCountry"/);
  assert.match(country, /value="Custom import country"/); assert.match(country, /aria-invalid="true"/);
  assert.match(country, /\(optional\)/); assert.match(country, /Check country/);
  const abaya = renderToStaticMarkup(React.createElement(Abaya, { attributes }));
  assert.match(abaya, /name="abayaImportOrigin"/); assert.match(abaya, /value="Custom location"/);
  assert.match(abaya, /role="combobox"/);
});

function apiHarness({ user = true, role = "seller", status = "approved", blocked = false, missing = false, fail = false } = {}) {
  const calls = [];
  const client = {
    auth: { getUser: async () => ({ data: { user: user ? { id: "actor" } : null } }) },
    from(table) {
      calls.push(table);
      const query = {
        select() { return query; }, eq() { return query; }, order() { return query; },
        async maybeSingle() { return { data: table === "user_roles" ? { role } : { role, seller_approval_status: status, is_blocked: blocked } }; },
        async range(start) { return fail ? { error: { code: "OTHER" } } : missing ? { error: { code: "PGRST205" } }
          : { data: start === 0 ? [{ value: "Dusty Pink" }, { value: "dusty pink" }, { value: "Navy" }] : [] }; },
        async limit() { return { data: [{ attributes: { variant_options: { colour: "Existing shade" } } }] }; },
      };
      return query;
    },
  };
  return { calls, GET: loader({ "@/lib/supabase/server": { createClient: async () => client } })("app/api/product-options/route.ts").GET };
}

test("saved-options API is private, verifies users and allows approved sellers/admins", async () => {
  const request = kind => new Request(`https://example.com/api/product-options?kind=${kind}`);
  for (const role of ["seller", "vendor", "admin"]) {
    const api = apiHarness({ role });
    const response = await api.GET(request("colour"));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    assert.deepEqual((await response.json()).values, ["Dusty Pink", "Navy"]);
  }
  for (const options of [{ user: false }, { role: "customer" }, { status: "pending" }, { status: "rejected" }, { blocked: true }]) {
    const api = apiHarness(options);
    assert.equal((await api.GET(request("colour"))).status, options.user === false ? 401 : 403);
    assert(!api.calls.includes("product_option_values"));
  }
  const api = apiHarness();
  assert.equal((await api.GET(request("invalid"))).status, 400);
  assert.equal(api.calls.length, 0);
  assert.equal((await apiHarness({ fail: true }).GET(request("colour"))).status, 503);
  const fallback = await apiHarness({ missing: true }).GET(request("colour"));
  assert.deepEqual((await fallback.json()).values, ["Existing shade"]);
});

test("database catalogue backfills, remembers new product options, deduplicates and survives product deletion", async () => {
  const db = await PGlite.create();
  const admin = "11111111-1111-4111-8111-111111111111", seller = "22222222-2222-4222-8222-222222222222";
  const customer = "33333333-3333-4333-8333-333333333333", blocked = "44444444-4444-4444-8444-444444444444";
  const pending = "55555555-5555-4555-8555-555555555555";
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema public,auth to authenticated;
      create table public.user_roles(user_id uuid, role text);
      create table public.profiles(id uuid, role text, seller_approval_status text, is_blocked boolean);
      create table public.products(id int primary key, attributes jsonb);
      insert into public.user_roles values ('${admin}','admin');
      insert into public.profiles values ('${seller}','vendor','approved',false), ('${customer}','customer',null,false),
        ('${blocked}','seller','approved',true), ('${pending}','seller','pending',false);
      insert into public.products values (1, '{"variant_options":{"colour":"Dusty   Pink"},"Import country":"United Arab Emirates","Imported from":"Dubai, UAE"}');`);
    const migration = fs.readFileSync(new URL("../supabase/migrations/20261210090000_shared_product_option_values.sql", import.meta.url), "utf8");
    await db.exec(migration); await db.exec(migration);
    assert.equal((await db.query("select * from public.product_option_values")).rows.length, 3);
    await db.exec(`insert into public.products values (2, '{"variant_options":{"colour":"dusty pink"}}'), (3, '{"variant_options":{"colour":"Ocean Mist"}}');
      update public.products set attributes = '{"variant_options":{"colour":"Soft Plum"}}' where id=3;
      delete from public.products;`);
    const colours = (await db.query("select value from public.product_option_values where kind='colour' order by value")).rows.map(row => row.value);
    assert.deepEqual(colours, ["Dusty Pink", "Ocean Mist", "Soft Plum"]);
    // A failed product save must roll back its colour too.
    await assert.rejects(db.transaction(async tx => {
      await tx.exec(`insert into public.products values (4, '{"variant_options":{"colour":"Rollback shade"}}')`);
      throw new Error("Failed product save");
    }));
    assert.equal((await db.query("select * from public.product_option_values where value='Rollback shade'")).rows.length, 0);
    const asUser = (actor, sql) => db.transaction(async tx => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [actor]);
      await tx.exec("set local role authenticated");
      return tx.query(sql);
    });
    for (const actor of [admin, seller]) assert.equal((await asUser(actor, "select * from public.product_option_values")).rows.length, 5);
    for (const actor of [customer, blocked, pending]) assert.equal((await asUser(actor, "select * from public.product_option_values")).rows.length, 0);
    await assert.rejects(asUser(seller, "insert into public.product_option_values(kind,value) values ('colour','Forged')"), /permission denied/);
    await assert.rejects(asUser(admin, "delete from public.product_option_values"), /permission denied/);
    await db.exec(`insert into public.products values (5, '{"variant_options":{"colour":["Bad"]},"Imported from":123}'),
      (6, '{"variant_options":{"colour":"Red, Green"}}');`);
    assert.equal((await db.query("select * from public.product_option_values")).rows.length, 5);
  } finally { await db.close(); }
});
