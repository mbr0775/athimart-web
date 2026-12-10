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
    const evaluated = { exports: {} }; cache.set(file, evaluated);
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

const mauve = "https://example.com/mauve.jpg", rose = "https://example.com/rose.jpg", general = "https://example.com/detail.jpg";
const helpers = loader()("lib/products/product-colour-images.ts");
const attributes = { pack_group: "same-abaya", variant_options: { colour: "Dusty Rose", size: "54" }, shared_variant_images: true,
  colour_gallery_urls: [general, mauve, rose], colour_image_map: { [general]: "", [mauve]: "Dusty Mauve", [rose]: "Dusty Rose" } };

test("customer photos match the selected colour, put its first photo first and retain general photos", () => {
  assert.deepEqual(helpers.productColourImages([general, mauve, rose], attributes), [rose, general]);
  assert.deepEqual(helpers.productColourImages([general, mauve, rose], { ...attributes, variant_options: { colour: "dusty mauve", size: "52" } }), [mauve, general]);
  assert.deepEqual(helpers.productColourImages([mauve, rose], {}), [mauve, rose]);
  assert.deepEqual(helpers.imagesForColour([mauve, rose], { [mauve]: "Dusty Mauve", [rose]: "Dusty Rose" }, "Green"), []);
  const { mapProduct } = loader()("lib/products/product-mapper.ts");
  const product = mapProduct({ id: "rose-54", name: "Abaya", image_urls: [general, mauve, rose], attributes });
  assert.deepEqual(product.imageUrls, [rose, general]);
});

test("the complete gallery survives editing while internal photo metadata stays out of specifications", () => {
  assert.deepEqual(helpers.colourGalleryUrls(attributes, [rose]), [general, mauve, rose]);
  const { productSpecifications } = loader()("lib/products/product-variants.ts");
  const visible = productSpecifications({ ...attributes, Material: "Chiffon", colour_image_options: ["Dusty Mauve", "Dusty Rose"] });
  assert.equal(visible.Material, "Chiffon");
  assert.equal(visible.Colour, "Dusty Rose");
  for (const key of ["colour_gallery_urls", "colour_image_map", "colour_image_options"]) assert.equal(visible[key], undefined);
});

test("validation prevents assigning photos to nonexistent variants and requires coverage or a general photo", () => {
  const form = new FormData(); form.set("category", "Fashion"); form.set("subCategory", "Abayas");
  form.set("colourImages", JSON.stringify({ [mauve]: "Green" }));
  assert.match(helpers.validateColourImages(helpers.parseColourImages(form, [mauve]), [{ colour: "Dusty Mauve", size: "52" }]), /Green/);
  form.set("colourImages", JSON.stringify({ [mauve]: "Dusty Mauve" }));
  assert.match(helpers.validateColourImages(helpers.parseColourImages(form, [mauve]), [{ colour: "Dusty Mauve" }, { colour: "Dusty Rose" }]), /Dusty Rose/);
  form.set("colourImages", JSON.stringify({ [mauve]: "" }));
  assert.equal(helpers.validateColourImages(helpers.parseColourImages(form, [mauve]), [{ colour: "Dusty Rose" }]), "");
  form.set("colourImages", JSON.stringify({ [mauve]: "x".repeat(49) }));
  assert.ok(helpers.parseColourImages(form, [mauve]).error);
});

function groupClient({ denyId, throwOnUpdate = false } = {}) {
  const calls = [];
  const siblings = [
    { id: "mauve-52", attributes: { ...attributes, variant_options: { colour: "Dusty Mauve", size: "52" }, Material: "Chiffon" }, image_urls: [mauve, rose] },
    { id: "rose-54", attributes, image_urls: [mauve, rose] },
  ];
  const client = { from() {
    let payload; const filters = [];
    const query = {
      select() { return query; }, eq(...args) { filters.push(args); return query; }, is(...args) { filters.push(args); return query; }, limit() { return query; },
      update(value) { if (throwOnUpdate) throw new Error("network failure"); payload = value; return query; },
      async maybeSingle() { const id = filters.find(([key]) => key === "id")[1]; calls.push({ payload, filters }); return { data: id === denyId ? null : { id }, error: null }; },
      then(resolve, reject) { calls.push({ filters, read: true }); return Promise.resolve({ data: siblings, error: null }).then(resolve, reject); },
    }; return query;
  } };
  return { client, calls, siblings };
}

test("editing colour photos updates sibling media with shop/group filters and never writes stock or price", async () => {
  const db = groupClient();
  const service = loader()("lib/products/colour-image-group-service.ts");
  const scope = { vendorId: "seller-owner", official: false, country: "LK" };
  const siblings = await service.loadColourImageGroup(db.client, "same-abaya", scope);
  const submission = { submitted: true, gallery: [mauve, rose], map: { [mauve]: "Dusty Mauve", [rose]: "Dusty Rose" }, error: "" };
  assert.equal(await service.syncColourImageGroup(db.client, siblings, ["rose-54"], submission, "same-abaya", scope), "");
  const writes = db.calls.filter(call => call.payload);
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].payload.image_urls, [mauve]);
  assert.deepEqual(Object.keys(writes[0].payload).sort(), ["attributes", "image_urls", "updated_at"]);
  assert.equal(writes[0].payload.attributes.Material, "Chiffon");
  assert.deepEqual(writes[0].payload.attributes.variant_options, { colour: "Dusty Mauve", size: "52" });
  for (const call of db.calls) {
    assert(call.filters.some(([key, value]) => key === "vendor_id" && value === "seller-owner"));
    assert(call.filters.some(([key, value]) => key === "attributes->>pack_group" && value === "same-abaya"));
    assert(call.filters.some(([key, value]) => key === "is_official_listing" && value === false));
    assert(call.filters.some(([key, value]) => key === "country_code" && value === "LK"));
  }
  const edited = await service.editableColourGallery(db.client, { category: "Fashion", subCategory: "Abayas", attributes, imageUrls: [rose] }, scope);
  assert.deepEqual(edited.imageUrls, [general, mauve, rose]);
  assert.deepEqual(new Set(edited.attributes.colour_image_options), new Set(["Dusty Mauve", "Dusty Rose"]));
});

test("denied or interrupted sibling updates report partial completion instead of reporting success", async () => {
  const service = loader()("lib/products/colour-image-group-service.ts");
  for (const options of [{ denyId: "mauve-52" }, { throwOnUpdate: true }]) {
    const db = groupClient(options);
    const result = await service.syncColourImageGroup(db.client, db.siblings, ["rose-54"], { submitted: true, gallery: [mauve, rose], map: { [mauve]: "Dusty Mauve", [rose]: "Dusty Rose" }, error: "" }, "same-abaya", { vendorId: "seller-owner", official: false, country: "LK" });
    assert.match(result, /colour photo updates could not be completed/);
  }
});

function hookHarness(overrides, { deferUpdates = false } = {}) {
  const states = [], refs = [], effects = [], pendingUpdates = []; let stateIndex = 0, refIndex = 0, effectIndex = 0;
  const react = { ...React,
    useId: () => "colour-photo",
    useState(initial) { const index = stateIndex++; if (!(index in states)) states[index] = typeof initial === "function" ? initial() : initial;
      return [states[index], value => {
        const apply = () => { states[index] = typeof value === "function" ? value(states[index]) : value; };
        if (deferUpdates) pendingUpdates.push(apply); else apply();
      }]; },
    useRef(initial) { return refs[refIndex++] ??= { current: initial }; },
    useEffect(effect, dependencies) { const index = effectIndex++; const old = effects[index]; if (!old || dependencies.some((value, i) => !Object.is(value, old.dependencies[i]))) effects[index] = { effect, dependencies, pending: true, cleanup: old?.cleanup }; },
  };
  const load = loader({ ...overrides, react });
  return { load, render(Component, props) { while (pendingUpdates.length) pendingUpdates.shift()(); stateIndex = 0; refIndex = 0; effectIndex = 0; return Component(props); },
    effects() { for (const effect of effects) if (effect.pending) { effect.cleanup?.(); effect.cleanup = effect.effect(); effect.pending = false; } } };
}
const nodes = root => !root || typeof root !== "object" ? [] : Array.isArray(root) ? root.flatMap(nodes) : [root, ...nodes(root.props?.children)];

test("upload UI waits for each photo's colour, uploads the right files and keeps assignments when reordered or removed", async () => {
  const uploads = [], submitListeners = new Set();
  const client = { auth: { getUser: async () => ({ data: { user: { id: "seller-owner" } }, error: null }) },
    storage: { from: () => ({ async upload(storagePath, file) { uploads.push({ storagePath, file }); return { error: null }; },
      getPublicUrl: storagePath => ({ data: { publicUrl: `https://example.com/${storagePath}` } }) }) } };
  const h = hookHarness({ "@/lib/supabase/client": { createClient: () => client }, "next/image": { __esModule: true, default: "mock-image" } });
  const Uploader = h.load("components/admin/product-image-uploader.tsx").ProductImageUploader;
  const props = {};
  let tree = h.render(Uploader, props);
  tree.props.ref.current = { closest: () => ({ elements: { namedItem: name => ({ value: name === "category" ? "Fashion" : name === "subCategory" ? "Abayas" : JSON.stringify([{ values: { colour: "Dusty Mauve", size: "52" } }, { values: { colour: "Dusty Rose", size: "54" } }]) }) },
    addEventListener(type, listener) { if (type === "submit") submitListeners.add(listener); }, removeEventListener(type, listener) { if (type === "submit") submitListeners.delete(listener); } }), scrollIntoView() {} };
  h.effects(); await Promise.resolve(); tree = h.render(Uploader, props);
  const files = [new File(["mauve bytes"], "mauve.jpg", { type: "image/jpeg" }), new File(["rose bytes"], "rose.jpg", { type: "image/jpeg" })];
  const fileInput = nodes(tree).find(node => node.props?.type === "file"); fileInput.props.onChange({ target: { files } });
  tree = h.render(Uploader, props); h.effects();
  assert.equal(uploads.length, 0);
  assert.equal(nodes(tree).find(node => node.props?.name === "imageUploadPending").props.value, "true");
  let prevented = false; for (const listener of submitListeners) listener({ preventDefault() { prevented = true; } });
  assert(prevented);
  const prompt = nodes(tree).find(node => node.props?.onUpload);
  assert.deepEqual(prompt.props.colours, ["Dusty Mauve", "Dusty Rose"]);
  prompt.props.onUpload(["Dusty Mauve", "Dusty Rose"]);
  await new Promise(resolve => setImmediate(resolve));
  tree = h.render(Uploader, props);
  assert.deepEqual(uploads.map(upload => upload.file.name), ["mauve.jpg", "rose.jpg"]);
  const urls = nodes(tree).find(node => node.props?.name === "imageUrls").props.value.split("\n");
  let mapping = JSON.parse(nodes(tree).find(node => node.props?.name === "colourImages").props.value);
  assert.equal(mapping[urls[0]], "Dusty Mauve"); assert.equal(mapping[urls[1]], "Dusty Rose");
  nodes(tree).find(node => node.props?.["aria-label"] === "Move product image 1 right").props.onClick();
  tree = h.render(Uploader, props);
  assert.deepEqual(nodes(tree).find(node => node.props?.name === "imageUrls").props.value.split("\n"), [urls[1], urls[0]]);
  mapping = JSON.parse(nodes(tree).find(node => node.props?.name === "colourImages").props.value);
  assert.equal(mapping[urls[0]], "Dusty Mauve");
  const article = nodes(tree).find(node => node.type === "article");
  const buttons = nodes(article).filter(node => node.type === "button"); buttons.at(-1).props.onClick();
  tree = h.render(Uploader, props);
  mapping = JSON.parse(nodes(tree).find(node => node.props?.name === "colourImages").props.value);
  assert.equal(mapping[urls[1]], undefined); assert.equal(mapping[urls[0]], "Dusty Mauve");
});

test("the upload prompt requires a colour choice for every selected file", () => {
  const h = hookHarness({});
  const Prompt = h.load("components/admin/colour-image-upload-prompt.tsx").default;
  let uploaded;
  const props = { files: [new File(["a"], "a.jpg", { type: "image/jpeg" }), new File(["b"], "b.jpg", { type: "image/jpeg" })],
    colours: ["Dusty Mauve", "Dusty Rose"], uploading: false, onUpload: value => { uploaded = value; }, onCancel() {} };
  let tree = h.render(Prompt, props);
  const uploadButton = value => nodes(value).find(node => node.type === "button" && node.props.children === "Upload assigned photos");
  assert.equal(uploadButton(tree).props.disabled, true);
  nodes(tree).find(node => node.props?.["aria-label"] === "Colour for a.jpg").props.onChange({ target: { value: "Dusty Mauve" } });
  tree = h.render(Prompt, props);
  assert.equal(uploadButton(tree).props.disabled, true);
  nodes(tree).find(node => node.props?.["aria-label"] === "Colour for b.jpg").props.onChange({ target: { value: "Dusty Rose" } });
  tree = h.render(Prompt, props);
  assert.equal(uploadButton(tree).props.disabled, false);
  uploadButton(tree).props.onClick();
  assert.deepEqual(uploaded, ["Dusty Mauve", "Dusty Rose"]);
});

test("photo colour choices survive deferred updates after a controlled select restores its DOM value", () => {
  const h = hookHarness({}, { deferUpdates: true });
  const Prompt = h.load("components/admin/colour-image-upload-prompt.tsx").default;
  let assignments;
  const props = { files: [new File(["photo"], "ivory.jpg", { type: "image/jpeg" })],
    colours: ["Ivory"], uploading: false, onUpload: value => { assignments = value; }, onCancel() {} };
  let tree = h.render(Prompt, props);
  const target = { value: "Ivory" };
  nodes(tree).find(node => node.type === "select").props.onChange({ target });
  // React can restore a controlled select before it runs a queued updater.
  target.value = "__choose__";
  tree = h.render(Prompt, props);
  assert.equal(nodes(tree).find(node => node.type === "select").props.value, "Ivory");
  const upload = nodes(tree).find(node => node.type === "button" && node.props.children === "Upload assigned photos");
  assert.equal(upload.props.disabled, false);
  upload.props.onClick();
  assert.deepEqual(assignments, ["Ivory"]);
});

test("changing an uploaded photo's colour captures its value before a deferred update", async () => {
  const h = hookHarness({ "next/image": { __esModule: true, default: "mock-image" } }, { deferUpdates: true });
  const Uploader = h.load("components/admin/product-image-uploader.tsx").ProductImageUploader;
  const props = { initialUrls: [general], initialAttributes: { variant_options: { colour: "Ivory" } } };
  let tree = h.render(Uploader, props);
  tree.props.ref.current = { closest: () => ({
    elements: { namedItem: name => ({ value: name === "category" ? "Fashion" : name === "subCategory" ? "Abayas" : "[]" }) },
    addEventListener() {}, removeEventListener() {},
  }) };
  h.effects(); await Promise.resolve(); tree = h.render(Uploader, props);
  const target = { value: "Ivory" };
  nodes(tree).find(node => node.type === "select").props.onChange({ target });
  target.value = "";
  tree = h.render(Uploader, props);
  assert.equal(nodes(tree).find(node => node.type === "select").props.value, "Ivory");
  assert.equal(JSON.parse(nodes(tree).find(node => node.props?.name === "colourImages").props.value)[general], "Ivory");
});

test("photo input events do not rebuild variant colours before the select change is committed", async () => {
  const h = hookHarness({ "next/image": { __esModule: true, default: "mock-image" } });
  const Uploader = h.load("components/admin/product-image-uploader.tsx").ProductImageUploader;
  const listeners = new Map();
  let reads = 0;
  let variantRows = [{ values: { colour: "Ivory", size: "52" } }];
  const props = {};
  let tree = h.render(Uploader, props);
  tree.props.ref.current = { closest: () => ({
    elements: { namedItem(name) { reads++; return { value: name === "category" ? "Fashion" : name === "subCategory" ? "Abayas" : JSON.stringify(variantRows) }; } },
    addEventListener(type, listener) { listeners.set(type, listener); }, removeEventListener() {},
  }) };
  h.effects(); await Promise.resolve(); tree = h.render(Uploader, props);
  const file = new File(["photo"], "ivory.jpg", { type: "image/jpeg" });
  nodes(tree).find(node => node.props?.type === "file").props.onChange({ target: { files: [file] } });
  tree = h.render(Uploader, props);
  const getColours = value => nodes(value).find(node => node.props?.onUpload).props.colours;
  const previousColours = getColours(tree);
  reads = 0;
  for (const type of ["input", "change"]) listeners.get(type)({ type, target: { name: "", value: "Ivory" } });
  await Promise.resolve(); tree = h.render(Uploader, props);
  assert.equal(reads, 0, "a photo selection must not trigger variant synchronization");
  assert.equal(getColours(tree), previousColours, "photo choices must not force a new colour list");
  variantRows = [...variantRows, { values: { colour: "Navy", size: "54" } }];
  listeners.get("productvariantschange")({ type: "productvariantschange" });
  await Promise.resolve(); tree = h.render(Uploader, props);
  assert.deepEqual(getColours(tree), ["Ivory", "Navy"]);
  assert(reads > 0, "actual variant edits still update photo colour choices");
});
