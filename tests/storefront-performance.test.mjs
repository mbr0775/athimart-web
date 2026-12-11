import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";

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

const nodes = root => !root || typeof root !== "object" ? [] : Array.isArray(root) ? root.flatMap(nodes) : [root, ...nodes(root.props?.children)];

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test("the homepage streams its hero before slow data and reuses the latest-products request", { timeout: 1000 }, async () => {
  const sellers = deferred(), products = deferred(), featured = deferred(), categories = deferred(), abayas = deferred();
  let latestCalls = 0;
  const override = {
    "next/server": { connection: async () => {} },
    "@/config/site": { siteConfig: { name: "AthiMart", url: "https://example.com", socialImage: "/social.png" } },
    "@/lib/shops/shop-service": { findHomeShops: () => sellers.promise },
    "@/lib/products/product-service": { getActiveProducts: () => { latestCalls++; return products.promise; }, getProductsBySubcategory: () => abayas.promise },
    "@/lib/products/product-home-service": { getFeaturedDrops: () => featured.promise },
    "@/lib/products/product-category-service": { getHomeCategoryPreviews: () => categories.promise },
  };
  for (const file of ["abaya-showcase", "gallery-coverflow", "hero-collection-section", "home-scroll-reveal", "latest-products-section", "markets-section", "product-discovery-section", "shop-category-section", "storefront-delivery-section", "why-athimart-section", "seller-showcase"]) {
    override[`@/components/home/${file}`] = { __esModule: true, default: file };
  }
  override["@/components/home/featured-products-carousel"] = { FeaturedProductsCarousel: "featured" };
  const Page = loader(override)("app/(store)/page.tsx").default;
  const tree = await Page();
  assert(nodes(tree).some(node => node.type === "hero-collection-section"), "Hero must be available while all database reads remain pending");
  const boundaries = nodes(tree).filter(node => node.type === React.Suspense);
  assert.equal(boundaries.length, 6);
  assert.equal(latestCalls, 1);
  const latestSections = boundaries.filter(node => node.props.children.props.data === boundaries[1].props.children.props.data);
  assert.equal(latestSections.length, 2, "Latest cards and discovery share the same request");
  products.resolve([{ id: "newest-product" }]);
  for (const boundary of latestSections) {
    const section = boundary.props.children;
    const rendered = await section.type(section.props);
    assert.deepEqual(rendered.props.products, [{ id: "newest-product" }]);
  }
  // Seller images and the remaining queries are still unresolved at this point.
});

test("decorative animation stops outside the viewport and in a hidden browser tab", t => {
  const previous = { window: globalThis.window, document: globalThis.document, observer: globalThis.IntersectionObserver };
  t.after(() => {
    globalThis.window = previous.window; globalThis.document = previous.document; globalThis.IntersectionObserver = previous.observer;
  });
  let effect, active, onIntersection, listener, disconnected = false, removed = false;
  globalThis.IntersectionObserver = class {
    constructor(callback) { onIntersection = callback; }
    observe() {}
    disconnect() { disconnected = true; }
  };
  globalThis.window = { IntersectionObserver: globalThis.IntersectionObserver };
  globalThis.document = { hidden: false, addEventListener: (_, action) => { listener = action; }, removeEventListener: () => { removed = true; } };
  const hooks = { ...React, useState: initial => [initial, value => { active = value; }], useEffect: action => { effect = action; } };
  const { useAnimationActive } = loader({ react: hooks })("lib/hooks/use-animation-active.ts");
  assert.equal(useAnimationActive({ current: {} }), false);
  const cleanup = effect();
  assert.equal(active, false);
  onIntersection([{ isIntersecting: true }]); assert.equal(active, true);
  globalThis.document.hidden = true; listener(); assert.equal(active, false);
  globalThis.document.hidden = false; listener(); assert.equal(active, true);
  onIntersection([{ isIntersecting: false }]); assert.equal(active, false);
  cleanup(); assert(disconnected && removed);
});
