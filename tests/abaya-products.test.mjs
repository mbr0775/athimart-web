import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";
import { createHmac } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
function loadModule(relativePath, overrides = {}) {
  const cache = new Map();
  function load(file) {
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
  return load(path.resolve(relativePath));
}

const { abayaSizes, mergeAbayaDetails } = loadModule("lib/products/abaya-details.ts");
const { readVariant, productSpecifications } = loadModule("lib/products/product-variants.ts");
const { productCategories, getSubcategoryByName } = loadModule("config/categories.ts");
const { mergeFashionDetails } = loadModule("lib/products/fashion-details.ts");
const { buildVariantEntry } = loadModule("lib/products/variant-entry.ts");
const productId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const sellerId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const expectedDetails = {
  Material: "Premium Nidha", Collection: "Premium wedding collection", "Imported from": "Dubai, UAE",
  "Design or work": "Beadwork", "Abaya style": "Open front", "Hijab included": "Yes", "Care instructions": "Hand wash gently",
};

function submission(withVariants = true) {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    name: "Beads work abaya", companyName: "Example Abaya Shop", category: "Fashion", subCategory: "Abayas",
    description: "Premium Nidha abaya with beadwork for weddings and special occasions.",
    priceLkr: "10300", originalPriceLkr: "13800", stock: "3", imageUrls: "https://example.com/abaya.jpg",
    abayaMaterial: " Premium Nidha ", abayaCollection: "Premium wedding collection", abayaImportOrigin: "Dubai, UAE",
    abayaDesign: "Beadwork", abayaStyle: "Open front", abayaHijab: "Yes", abayaCare: "Hand wash gently",
    attributes: JSON.stringify({ "Custom detail": "Keep me" }), isActive: "on",
  })) form.set(key, value);
  if (withVariants) {
    form.set("variantMode", "multiple");
    form.set("variantRows", JSON.stringify(abayaSizes.map((size, index) => ({
      values: { size }, price: String(10300 + index * 100), originalPrice: "13800", stock: String(3 + index),
    }))));
  }
  return form;
}

function actionHarness(role, editing, savedAttributes = {}) {
  const writes = [];
  const current = {
    id: productId, slug: "beads-work-abaya", sku: "ABAYA-EXISTING", category: "Fashion", sub_category: "Abayas",
    seller_name: "Example Abaya Shop", vendor_id: sellerId, is_official_listing: false, country_code: "LK",
    image_urls: ["https://example.com/abaya.jpg"], attributes: savedAttributes,
  };
  const client = {
    from() {
      let writing = false;
      const query = {
        select() { return query; }, eq() { return query; }, neq() { return query; }, is() { return query; },
        ilike() { return query; }, limit() { return query; },
        maybeSingle: async () => ({ data: editing ? current : null, error: null }),
        insert(rows) { writing = true; writes.push(...rows); return query; },
        upsert(rows) { writing = true; writes.push(...rows); return query; },
        update(row) { writing = true; writes.push(row); return query; },
        then(resolve, reject) { return Promise.resolve({ data: writing ? [{ id: productId }] : [], error: null }).then(resolve, reject); },
      };
      return query;
    },
  };
  const overrides = {
    "next/cache": { revalidatePath() {} },
    "next/navigation": { redirect(url) { throw new Error(`REDIRECT:${url}`); } },
    "@/lib/auth/admin": { getCurrentAdmin: async () => ({ user: { id: sellerId }, role: "admin" }) },
    "@/lib/auth/seller": { getCurrentSeller: async () => ({ user: { id: sellerId }, profile: { publicName: "Example Abaya Shop" } }) },
    "@/lib/supabase/server": { createClient: async () => client },
    "@/lib/shops/listing-assignment": { getListingAssignment: async () => ({ sellerName: "Example Abaya Shop", listing: { vendor_id: sellerId, is_official_listing: false } }) },
    "@/lib/storage/product-image-storage": { getRemovedProductImagePaths: () => [] },
  };
  const actions = loadModule(`app/(${role})/${role}/products/${editing ? "[productId]/edit" : "new"}/actions.ts`, overrides);
  return { writes, run: form => editing ? actions.updateProduct(productId, { message: "", fieldErrors: {} }, form) : actions.createProduct({ message: "", fieldErrors: {} }, form) };
}

test("Fashion has a routable Abayas type and both category forms expose editable saved details", () => {
  assert.equal(getSubcategoryByName("Fashion", "Abayas").slug, "abayas");
  const admin = loadModule("components/admin/product-form/product-category-fields.tsx").default;
  const seller = loadModule("components/seller/product-category-fields.tsx").ProductCategoryFields;
  for (const [Component, props] of [
    [admin, { selectedCategory: "Fashion", selectedSubcategory: "Abayas", onCategoryChange() {}, onSubcategoryChange() {} }],
    [seller, { initialCategory: "Fashion", initialSubcategory: "Abayas", inputClassName: () => "" }],
  ]) {
    const html = renderToStaticMarkup(React.createElement(Component, { ...props, categories: productCategories, attributes: expectedDetails, errors: {} }));
    for (const name of ["abayaMaterial", "abayaCollection", "abayaImportOrigin", "abayaDesign", "abayaStyle", "abayaHijab", "abayaCare"]) {
      assert.ok(html.includes(`name="${name}"`), `Missing ${name}`);
    }
    assert.match(html, /value="Premium Nidha"/);
    assert.match(html, /value="Yes" selected/);
    assert.match(html, /52, 54, 56 and 58/);
  }
});

for (const role of ["admin", "seller"]) {
  for (const editing of [false, true]) {
    const label = `${role} ${editing ? "edit" : "create"}`;
    test(`${label} saves Abaya specifications, distinct size stock and offer prices`, async () => {
      const { writes, run } = actionHarness(role, editing);
      await assert.rejects(run(submission()), /REDIRECT:/);
      assert.equal(writes.length, 4);
      const skus = new Set();
      let group;
      for (const [index, row] of writes.entries()) {
        for (const [key, value] of Object.entries(expectedDetails)) assert.equal(row.attributes[key], value);
        assert.equal(row.attributes["Custom detail"], "Keep me");
        const variant = readVariant(row.attributes);
        assert.equal(variant.values.size, abayaSizes[index]);
        group ??= variant.group;
        assert.equal(variant.group, group);
        assert.ok(group);
        assert.equal(row.stock, 3 + index);
        assert.equal(row.price_lkr, 10300 + index * 100);
        assert.equal(row.original_price_lkr, 13800);
        assert.ok(row.discount_percent > 0);
        assert.equal(productSpecifications(row.attributes).Material, "Premium Nidha");
        assert.equal(productSpecifications(row.attributes).Size, abayaSizes[index]);
        skus.add(row.sku);
      }
      assert.equal(skus.size, 4);
      if (editing) assert.equal(writes[0].sku, "ABAYA-EXISTING");
    });

    test(`${label} rejects invalid Abaya fields before database writes`, async () => {
      const { writes, run } = actionHarness(role, editing);
      const form = submission();
      form.set("abayaMaterial", "x".repeat(241));
      form.set("abayaHijab", "Sometimes");
      const result = await run(form);
      assert.ok(result.fieldErrors.abayaMaterial);
      assert.ok(result.fieldErrors.abayaHijab);
      assert.equal(writes.length, 0);
    });
  }

  test(`${role} edit clears a saved Abaya detail and preserves unrelated attributes`, async () => {
    const { writes, run } = actionHarness(role, true, { ...expectedDetails, "Custom detail": "Keep me" });
    const form = submission(false);
    // The seller's existing custom JSON also contains the original value.
    form.set("attributes", JSON.stringify({ ...expectedDetails, "Custom detail": "Keep me" }));
    form.set("abayaMaterial", "");
    await assert.rejects(run(form), /REDIRECT:/);
    assert.equal(writes.length, 1);
    assert.equal(writes[0].attributes.Material, undefined);
    assert.equal(writes[0].attributes["Custom detail"], "Keep me");
  });
}

for (const role of ["admin", "seller"]) {
  for (const editing of [false, true]) {
    test(`${role} ${editing ? "edit" : "create"} saves colour photos for each exact size and colour`, async () => {
      const { writes, run } = actionHarness(role, editing);
      const form = submission(false);
      const mauve = "https://example.com/mauve.jpg", rose = "https://example.com/rose.jpg";
      form.set("imageUrls", `${mauve}\n${rose}`);
      form.set("colourImages", JSON.stringify({ [mauve]: "Dusty Mauve", [rose]: "Dusty Rose" }));
      form.set("variantMode", "multiple");
      form.set("variantRows", JSON.stringify([
        { values: { colour: "Dusty Mauve", size: "52" }, price: "10300", originalPrice: "13800", stock: "3" },
        { values: { colour: "Dusty Mauve", size: "54" }, price: "10400", originalPrice: "13800", stock: "4" },
        { values: { colour: "Dusty Rose", size: "54" }, price: "10500", originalPrice: "13800", stock: "5" },
      ]));
      await assert.rejects(run(form), /REDIRECT:/);
      assert.equal(writes.length, 3);
      assert.deepEqual(writes.map(row => row.image_urls), [[mauve], [mauve], [rose]]);
      assert.deepEqual(writes.map(row => row.stock), [3, 4, 5]);
      for (const row of writes) {
        assert.deepEqual(row.attributes.colour_gallery_urls, [mauve, rose]);
        assert.equal(productSpecifications(row.attributes).colour_image_map, undefined);
      }
    });
    test(`${role} ${editing ? "edit" : "create"} rejects incomplete uploads and invalid colour photo assignments`, async () => {
      for (const [field, value] of [["imageUploadPending", "true"], ["colourImages", "not-json"], ["colourImages", JSON.stringify({ "https://foreign.example/extra.jpg": "Maroon" })]]) {
        const { writes, run } = actionHarness(role, editing);
        const form = submission(); form.set(field, value);
        const result = await run(form);
        assert.ok(result.fieldErrors.imageUrls);
        assert.equal(writes.length, 0);
      }
    });
  }
}

test("non-Abaya products ignore Abaya inputs and older forms preserve existing details", () => {
  const form = submission();
  form.set("subCategory", "Women Clothing");
  assert.deepEqual(mergeAbayaDetails(form, { Material: "Cotton" }), { attributes: { Material: "Cotton" }, fieldErrors: {} });
  const olderForm = new FormData();
  olderForm.set("category", "Fashion");
  olderForm.set("subCategory", "Abayas");
  assert.deepEqual(mergeAbayaDetails(olderForm, expectedDetails).attributes, expectedDetails);
});

test("both category forms expose one editable import-country field for every Fashion type", () => {
  const admin = loadModule("components/admin/product-form/product-category-fields.tsx").default;
  const seller = loadModule("components/seller/product-category-fields.tsx").ProductCategoryFields;
  for (const type of productCategories.find(category => category.name === "Fashion").subcategories) {
    for (const [Component, props] of [
      [admin, { selectedCategory: "Fashion", selectedSubcategory: type.name, onCategoryChange() {}, onSubcategoryChange() {} }],
      [seller, { initialCategory: "Fashion", initialSubcategory: type.name, inputClassName: () => "" }],
    ]) {
      const html = renderToStaticMarkup(React.createElement(Component, { ...props, categories: productCategories,
        attributes: { "Import country": "United Arab Emirates" }, errors: {} }));
      assert.equal((html.match(/name="importCountry"/g) ?? []).length, 1);
      assert.match(html, /value="United Arab Emirates"/);
      assert.match(html, /Import country/);
    }
  }
  const grocery = renderToStaticMarkup(React.createElement(seller, { categories: productCategories,
    initialCategory: "Grocery", initialSubcategory: "Biscuits & Snacks", inputClassName: () => "", errors: {} }));
  assert.ok(!grocery.includes('name="importCountry"'));
});

for (const role of ["admin", "seller"]) {
  for (const editing of [false, true]) {
    const label = `${role} ${editing ? "edit" : "create"}`;
    test(`${label} persists an import country for every Fashion type without changing the sales market`, async () => {
      for (const type of productCategories.find(category => category.name === "Fashion").subcategories) {
        const { writes, run } = actionHarness(role, editing);
        const form = submission(false);
        form.set("subCategory", type.name);
        form.set("importCountry", "  United Arab Emirates  ");
        await assert.rejects(run(form), /REDIRECT:/);
        assert.equal(writes.length, 1);
        assert.equal(writes[0].attributes["Import country"], "United Arab Emirates");
        assert.ok(!Object.hasOwn(writes[0], "country_code") || writes[0].country_code === "LK");
      }
    });
    test(`${label} rejects invalid import-country input before writing`, async () => {
      const { writes, run } = actionHarness(role, editing);
      const form = submission(false);
      form.set("importCountry", "x".repeat(101));
      const result = await run(form);
      assert.ok(result.fieldErrors.importCountry);
      assert.equal(writes.length, 0);
    });
  }
  test(`${role} edit can clear an import country while retaining the legacy import location`, async () => {
    const saved = { "Import country": "United Arab Emirates", "Imported from": "Dubai, UAE" };
    const { writes, run } = actionHarness(role, true, saved);
    const form = submission(false);
    form.set("attributes", JSON.stringify(saved));
    form.set("importCountry", "");
    await assert.rejects(run(form), /REDIRECT:/);
    assert.equal(writes[0].attributes["Import country"], undefined);
    assert.equal(writes[0].attributes["Imported from"], "Dubai, UAE");
  });
}

test("country parsing rejects files, preserves omitted fields and ignores country inputs outside Fashion", () => {
  const form = submission(false);
  form.set("importCountry", new File(["UAE"], "country.txt"));
  assert.ok(mergeFashionDetails(form, {}).fieldErrors.importCountry);
  form.delete("importCountry");
  const attributes = { "Import country": "United Arab Emirates" };
  assert.deepEqual(mergeFashionDetails(form, attributes).attributes["Import country"], "United Arab Emirates");
  form.set("category", "Grocery");
  form.set("importCountry", "India");
  assert.deepEqual(mergeFashionDetails(form, {}).attributes, {});
});

test("clothing entries create only the sizes entered for each colour and reject multiple colours in one entry", () => {
  const maroon = buildVariantEntry(["colour", "size"], { colour: "Maroon", size: "52, 54" }, false, true);
  const green = buildVariantEntry(["colour", "size"], { colour: "Green", size: "54" }, false, true);
  assert(maroon.valid && green.valid);
  assert.deepEqual([...maroon.values, ...green.values], [
    { colour: "Maroon", size: "52" }, { colour: "Maroon", size: "54" }, { colour: "Green", size: "54" },
  ]);
  assert(!buildVariantEntry(["colour", "size"], { colour: "Maroon, Green", size: "52, 54" }, false, true).valid);
  assert(!buildVariantEntry(["colour", "size"], { colour: "", size: "52" }, false, true).valid);
  const grocery = buildVariantEntry(["packSize"], { packSize: "100 g, 250 g" }, false, false);
  assert(grocery.valid);
  assert.equal(grocery.values.length, 2);
});

for (const role of ["admin", "seller"]) {
  for (const editing of [false, true]) {
    const label = `${role} ${editing ? "edit" : "create"}`;
    test(`${label} saves separate brand, size, colour, price and stock without creating missing combinations`, async () => {
      const { writes, run } = actionHarness(role, editing);
      const form = submission(false);
      const maroon = buildVariantEntry(["colour", "size"], { colour: "Maroon", size: "52, 54" }, false, true);
      const green = buildVariantEntry(["colour", "size"], { colour: "Green", size: "54" }, false, true);
      assert(maroon.valid && green.valid);
      const combinations = [...maroon.values, ...green.values];
      form.set("brand", "Example Brand");
      form.set("variantMode", "multiple");
      form.set("variantRows", JSON.stringify(combinations.map((values, index) => ({
        values, price: String(10300 + index * 100), originalPrice: "13800", stock: String(index + 3),
      }))));
      await assert.rejects(run(form), /REDIRECT:/);
      assert.equal(writes.length, 3);
      assert.deepEqual(writes.map(row => readVariant(row.attributes).values), combinations);
      assert.deepEqual(writes.map(row => row.stock), [3, 4, 5]);
      assert.deepEqual(writes.map(row => row.price_lkr), [10300, 10400, 10500]);
      assert(writes.every(row => row.brand === "Example Brand"));
      assert.equal(new Set(writes.map(row => row.sku)).size, 3);
      assert.equal(new Set(writes.map(row => readVariant(row.attributes).group)).size, 1);
      assert(!writes.some(row => readVariant(row.attributes).values.size === "52" && readVariant(row.attributes).values.colour === "Green"));
    });
    test(`${label} rejects duplicate size and colour combinations`, async () => {
      const { writes, run } = actionHarness(role, editing);
      const form = submission(false);
      form.set("variantMode", "multiple");
      form.set("variantRows", JSON.stringify([
        { values: { colour: "Maroon", size: "52" }, price: "10300", originalPrice: "", stock: "3" },
        { values: { colour: "maroon", size: "52" }, price: "10300", originalPrice: "", stock: "4" },
      ]));
      const result = await run(form);
      assert.ok(result.fieldErrors.variants);
      assert.equal(writes.length, 0);
    });
  }
}


for (const role of ["admin", "seller"]) {
  for (const editing of [false, true]) {
    test(`${role} ${editing ? "edit" : "create"} persists a verified video across new variants and rejects tampering before writes`, async () => {
      const settings = { CLOUDINARY_CLOUD_NAME: "test-cloud", CLOUDINARY_API_KEY: "test-key", CLOUDINARY_API_SECRET: "test-secret", CLOUDINARY_VIDEO_UPLOAD_PRESET: "signed-videos" };
      const previous = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
      Object.assign(process.env, settings);
      try {
        const publicId = `athimart/product-videos/${sellerId}/${productId}`;
        const version = Math.floor(Date.now() / 1000);
        const metadata = { publicId, ownerId: sellerId, cloudName: "test-cloud", version,
          url: `https://res.cloudinary.com/test-cloud/video/upload/v${version}/${publicId}.mp4`, bytes: 500, duration: 5 };
        const video = { ...metadata, proof: createHmac("sha256", "test-secret").update(JSON.stringify(metadata)).digest("hex") };
        const db = actionHarness(role, editing);
        const form = submission(); form.set("productVideo", JSON.stringify(video));
        await assert.rejects(db.run(form), /REDIRECT:/);
        assert.equal(db.writes.length, 4);
        assert(db.writes.every(row => row.attributes.product_video.url === video.url));
        assert.equal(new Set(db.writes.map(row => row.attributes.variant_options.size)).size, 4);
        const draft = actionHarness(role, editing);
        const draftForm = submission();
        draftForm.delete("isActive");
        draftForm.set("productVideo", JSON.stringify(video));
        draftForm.set("productVideoPending", "false");
        if (role === "admin") draftForm.set("imageUrls", "");
        await assert.rejects(draft.run(draftForm), /REDIRECT:/);
        assert(draft.writes.every(row => row.is_active === false && row.attributes.product_video.url === video.url));
        if (role === "admin") assert(draft.writes.every(row => row.image_urls.length === 0));
        const rejected = actionHarness(role, editing);
        form.set("productVideo", JSON.stringify({ ...video, bytes: 999 }));
        const result = await rejected.run(form);
        assert.ok(result.fieldErrors.productVideo);
        assert.equal(rejected.writes.length, 0);
        const removed = actionHarness(role, editing, { product_video: video, "Custom detail": "Keep me" });
        form.set("productVideo", "");
        await assert.rejects(removed.run(form), /REDIRECT:/);
        assert(removed.writes.every(row => row.attributes.product_video === undefined));
      } finally {
        for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
      }
    });
  }
}
