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

function product(size = "54", price = 10300, stock = 3) {
  return {
    id: `product-${size}`, slug: `beadwork-abaya-${size}`, name: `Beadwork abaya ${size}`,
    companyName: "Example Abaya Shop", sellerName: "Example Abaya Shop", shopId: "22222222-2222-4222-8222-222222222222",
    brand: null, model: null, sku: `ABAYA-${size}`, category: "Fashion", subCategory: "Abayas",
    description: "Beadwork Abaya in premium Nidha fabric. Check the seller's measurements before ordering.",
    seoTitle: null, seoDescription: null, emoji: "👗", prices: { LKR: price, USD: 0, MVR: 0 },
    originalPrices: { LKR: 13800, USD: 0, MVR: 0 }, discountPercent: 25,
    stock, isActive: true, isFeatured: false, featuredDrop: false, imageUrls: [],
    attributes: { Material: "Premium Nidha", Collection: "Wedding collection", "Imported from": "Dubai, UAE", "Import country": "United Arab Emirates",
      "Design or work": "Beadwork", "Abaya style": "Open front", "Hijab included": "Yes", "Care instructions": "Hand wash gently",
      pack_group: "abaya-group", variant_options: { size, colour: "Navy" }, shared_variant_images: true,
    }, countryCode: "LK", createdAt: "2026-12-09", updatedAt: null,
  };
}

const variants = [product("56", 10800, 0), product("52", 10300, 4), product("54", 10300, 3)].map(item => ({
  label: `${item.attributes.variant_options.size} / Navy`, values: item.attributes.variant_options,
  details: item,
  product: { productId: item.id, slug: item.slug, name: item.name, companyName: item.companyName,
    category: item.category, subCategory: item.subCategory, imageUrl: null, emoji: item.emoji,
    unitPrice: item.prices.LKR, stock: item.stock, currencyCode: "LKR" },
}));

const Link = ({ children, ...props }) => {
  delete props.scroll;
  return React.createElement("a", props, children);
};
const Gallery = props => React.createElement("div", { "data-gallery": props.presentation, "data-product-name": props.productName });
const CartButton = ({ product: item }) => React.createElement("button", {
  "data-cart-product": item.productId, "data-price": item.unitPrice, "data-stock": item.stock, disabled: item.stock <= 0,
}, "Add to Cart");
const common = {
  "@/components/navigation/navigation-link": { __esModule: true, default: Link },
  "@/components/cart/add-to-cart-button": { __esModule: true, default: CartButton },
  "./product-gallery": { ProductGallery: Gallery },
  "@/components/products/product-gallery": { ProductGallery: Gallery },
  "@/lib/fonts": { editorialFont: { variable: "editorial-font" } },
};

test("Abaya origin prefers the import country, falls back to legacy origin and never uses the sales market", () => {
  const { abayaOrigin } = loader()("lib/products/abaya-storefront.ts");
  assert.equal(abayaOrigin({ "Import country": " United Arab Emirates ", "Imported from": "Dubai" }), "United Arab Emirates");
  assert.equal(abayaOrigin({ "Imported from": " Dubai, UAE " }), "Dubai, UAE");
  assert.equal(abayaOrigin({ country_code: "LK", "Import country": 123 }), "");
});

test("Abaya sizes and colours update price, stock, cart and URL locally while shared media stays mounted", t => {
  const originalWindow = globalThis.window;
  const urls = [];
  globalThis.window = { history: { replaceState: (_, __, url) => urls.push(url) } };
  t.after(() => { globalThis.window = originalWindow; });
  let selected;
  const load = loader({ ...common, react: { ...React, useState: initial => [selected ?? initial, value => { selected = value; }] } });
  const View = load("components/products/abaya-product-view.tsx").default;
  const Picker = load("components/products/clothing-variant-picker.tsx").default;
  const green = { ...product("54", 11400, 1), id: "green-54", slug: "green-abaya-54", imageUrls: ["https://example.com/green.jpg"],
    attributes: { ...product().attributes, variant_options: { size: "54", colour: "Green" } } };
  const greenOption = load("lib/products/clothing-variants.ts").clothingVariantOptions(green, [])[0];
  const props = { product: product(), variants: [...variants, greenOption] };
  const nodes = root => !root || typeof root !== "object" ? [] : Array.isArray(root) ? root.flatMap(nodes) : [root, ...nodes(root.props?.children)];
  const render = () => View(props);
  const find = (tree, type) => nodes(tree).find(node => node.type === type);
  function choose(tree, label) {
    const picker = Picker(find(tree, Picker).props);
    const choice = nodes(picker).find(node => node.props?.["aria-label"]?.startsWith(label));
    let prevented = false;
    choice.props.onNavigate({ preventDefault() { prevented = true; } });
    assert.equal(prevented, true, "Cancel route navigation before global loading feedback starts");
  }
  let tree = render();
  const originalMediaKey = find(tree, Gallery).key;
  choose(tree, "Size 56,");
  tree = render();
  assert.equal(find(tree, Gallery).key, originalMediaKey, "Selecting a size must not restart shared media");
  assert.deepEqual([find(tree, CartButton).props.product.productId, find(tree, CartButton).props.product.unitPrice,
    find(tree, CartButton).props.product.stock], ["product-56", 10800, 0]);
  assert.match(renderToStaticMarkup(tree), /Size 56 in Navy is currently out of stock/);
  choose(tree, "Size 54,");
  tree = render();
  choose(tree, "Green, size 54,");
  tree = render();
  assert.notEqual(find(tree, Gallery).key, originalMediaKey, "A different colour photo must replace the media");
  assert.deepEqual(find(tree, Gallery).props.images, green.imageUrls);
  assert.deepEqual([find(tree, CartButton).props.product.productId, find(tree, CartButton).props.product.unitPrice,
    find(tree, CartButton).props.product.stock], ["green-54", 11400, 1]);
  assert.match(renderToStaticMarkup(tree), /Selected size: 54.*Green/);
  assert.equal(urls.length, 3);
  assert.match(urls.at(-1), /green-abaya-54$/);
});

test("the variant lookup supplies the saved Abaya details needed for immediate local selection", async () => {
  const items = [product("54"), product("56", 10800, 0)];
  const filters = [];
  const query = { select() { return query; }, eq(key, value) { filters.push([key, value]); return query; },
    order() { return query; }, limit: async () => ({ data: items, error: null }) };
  const load = loader({ "@/lib/supabase/public-client": { publicSupabase: { from: () => query } },
    "./product-mapper": { mapProduct: item => item } });
  const options = await load("lib/products/product-variant-service.ts").findProductVariants(items[0]);
  assert.equal(options.length, 2);
  assert.equal(options.find(option => option.product.productId === "product-56").details, items[1]);
  assert(filters.some(([key, value]) => key === "is_active" && value === true));
  assert(filters.some(([key, value]) => key === "vendor_id" && value === items[0].shopId));
  const compact = await load("lib/products/product-variant-service.ts").findProductVariants(items[0], false);
  assert(compact.every(option => !option.details), "Cart option responses must not carry complete product descriptions and galleries");
});

test("other clothing and pack sizes also select locally with exact pricing and inventory", t => {
  const originalWindow = globalThis.window;
  globalThis.window = { history: { replaceState() {} } };
  t.after(() => { globalThis.window = originalWindow; });
  for (const clothing of [true, false]) {
    let selected;
    const load = loader({ ...common, react: { ...React, useState: initial => [selected ?? initial, value => { selected = value; }] } });
    const View = load("components/products/product-detail-view.tsx").default;
    const Picker = load("components/products/clothing-variant-picker.tsx").default;
    const make = (size, price, stock) => ({ ...product(size, price, stock), category: clothing ? "Fashion" : "Grocery",
      subCategory: clothing ? "Women Clothing" : "Rice, Grains & Pulses",
      attributes: { pack_group: "one-product", variant_options: clothing ? { size, colour: "Navy" } : { packSize: size } } });
    const initial = make("54", 10300, 3), next = make("56", 10800, 0);
    const options = [initial, next].map(item => load("lib/products/clothing-variants.ts").clothingVariantOptions(item, [])[0]);
    const props = { product: initial, variants: options };
    const nodes = root => !root || typeof root !== "object" ? [] : Array.isArray(root) ? root.flatMap(nodes) : [root, ...nodes(root.props?.children)];
    let tree = View(props);
    const mediaKey = nodes(tree).find(node => node.type === Gallery).key;
    const choices = clothing ? Picker(nodes(tree).find(node => node.type === Picker).props) : tree;
    const choice = nodes(choices).find(node => node.props?.href?.endsWith(next.slug) && node.props.onNavigate);
    let prevented = false;
    choice.props.onNavigate({ preventDefault() { prevented = true; } });
    assert(prevented);
    tree = View(props);
    const cart = nodes(tree).find(node => node.type === CartButton).props.product;
    assert.deepEqual([cart.productId, cart.unitPrice, cart.stock], [next.id, 10800, 0]);
    assert.equal(nodes(tree).find(node => node.type === Gallery).key, mediaKey);
  }
});

test("Abaya showcase filters real origins, excludes other categories and preserves listings without an origin", () => {
  let selected = null;
  const hooks = { ...React, useId: () => "showcase-test", useState: () => [selected, value => { selected = value; }] };
  const Showcase = loader({ ...common, react: hooks, "next/image": { __esModule: true, default: "mock-image" } })("components/home/abaya-showcase.tsx").default;
  const items = [product(), { ...product(), id: "turkey", name: "Turkish abaya", attributes: { "Import country": "Turkey" } },
    { ...product(), id: "unknown", name: "Origin pending abaya", attributes: {} },
    { ...product(), id: "grocery", name: "Grocery item", category: "Grocery" }];
  const props = { products: items, collection: true };
  const nodes = root => !root || typeof root !== "object" ? [] : Array.isArray(root) ? root.flatMap(nodes) : [root, ...nodes(root.props?.children)];
  let tree = Showcase(props);
  let html = renderToStaticMarkup(tree);
  assert.match(html, /Showing 3 of 3 abayas/);
  assert.match(html, /Origin not specified/);
  assert.ok(!html.includes("Grocery item"));
  const turkey = nodes(tree).find(node => node.type === "button" && node.props.children[0] === "Turkey");
  turkey.props.onClick();
  html = renderToStaticMarkup(Showcase(props));
  assert.match(html, /Showing 1 of 1 abayas/);
  assert.match(html, /Turkish abaya/);
  assert.ok(!html.includes("Origin pending abaya"));
  assert.ok(!html.includes("Beadwork abaya"));
  tree = Showcase(props);
  nodes(tree).find(node => node.type === "button" && node.props.children[0] === "All origins ").props.onClick();
  assert.match(renderToStaticMarkup(Showcase(props)), /Showing 3 of 3 abayas/);
});

test("Abaya showcase limits the home preview and handles empty and failed collections honestly", () => {
  const Showcase = loader({ ...common, "next/image": { __esModule: true, default: "mock-image" } })("components/home/abaya-showcase.tsx").default;
  const products = Array.from({ length: 6 }, (_, index) => ({ ...product(), id: `abaya-${index}` }));
  const render = props => renderToStaticMarkup(React.createElement(Showcase, props));
  assert.match(render({ products }), /Showing 4 of 6 abayas/);
  assert.match(render({ products, collection: true }), /Showing 6 of 6 abayas/);
  assert.match(render({ products: [] }), /A new edit is on its way/);
  assert.match(render({ products: [], hasError: true }), /temporarily unavailable/);
  assert.ok(!render({ products: [] }).includes("United Arab Emirates"));
});

test("Abaya presentation shows saved fashion details, real size choices and the selected variant's purchase data", () => {
  const View = loader(common)("components/products/abaya-product-view.tsx").default;
  const html = renderToStaticMarkup(React.createElement(View, { product: product(), variants }));
  for (const text of ["data-product-presentation=\"abaya\"", "data-gallery=\"fashion\"", "Choose your size", "Premium Nidha", "Wedding collection", "Dubai, UAE", "United Arab Emirates", "Import country", "Beadwork", "Hand wash gently", "Find your fit", "Selected size: 54", "Sold out", "Rs 10,300"]) assert.ok(html.includes(text), text);
  assert.match(html, /<h1[^>]*>Beadwork abaya<\/h1>/);
  assert.ok(html.indexOf('aria-label="Size 52') < html.indexOf('aria-label="Size 54'));
  assert.ok(html.indexOf('aria-label="Size 54') < html.indexOf('aria-label="Size 56'));
  assert.match(html, /beadwork-abaya-54[^>]*aria-current="page"/);
  assert.match(html, /data-cart-product="product-54" data-price="10300" data-stock="3"/);
  assert.ok(!html.includes("Size 58")); // Never invent unavailable sizes from the admin shortcuts.
  assert.ok(!html.includes("pack_group"));
  assert.ok(!html.includes("variant_options"));
});

test("a sold-out selected size keeps its own price and disabled cart action", () => {
  const View = loader(common)("components/products/abaya-product-view.tsx").default;
  const html = renderToStaticMarkup(React.createElement(View, { product: product("56", 10800, 0), variants }));
  assert.match(html, /Size 56 in Navy is currently out of stock/);
  assert.match(html, /data-cart-product="product-56" data-price="10800" data-stock="0" disabled/);
  assert.match(html, /Rs 10,800/);
});

test("Abayas without optional details or variants show no fabricated collection, size chart or size choices", () => {
  const View = loader(common)("components/products/abaya-product-view.tsx").default;
  const item = { ...product(), name: "Plain Abaya", attributes: {}, discountPercent: 0 };
  const html = renderToStaticMarkup(React.createElement(View, { product: item, variants: [] }));
  assert.ok(!html.includes("Wedding collection"));
  assert.ok(!html.includes("Choose your size"));
  assert.ok(!html.includes("Offer price"));
  assert.match(html, /data-cart-product="product-54"/);
});

test("seller-provided measurements remain visible while internal variant fields are hidden", () => {
  const { abayaSpecifications } = loader()("lib/products/abaya-storefront.ts");
  const details = abayaSpecifications({ ...product().attributes, Bust: "Seller supplied measurement", lining: "Fully lined", "Product type": "Abayas" });
  assert.ok(details.some(item => item.label === "Bust" && item.value === "Seller supplied measurement"));
  assert.ok(!details.some(item => /pack_group|variant_options|Product type/.test(item.label)));
});

test("grouped Abaya cards collect actual numeric sizes and link to an available size", () => {
  const { groupCatalogProducts } = loader()("lib/products/group-catalog-products.ts");
  const soldOut = product("56", 10800, 0);
  const available = product("52", 10300, 4);
  const grouped = groupCatalogProducts([soldOut, available, product("54")]);
  assert.equal(grouped.length, 1);
  assert.deepEqual(grouped[0].availableSizes, ["52", "54", "56"]);
  assert.equal(grouped[0].id, available.id);
  assert.equal(grouped[0].name, "Beadwork abaya");
  assert.equal(soldOut.name, "Beadwork abaya 56");
  const otherShop = { ...product("58"), shopId: "33333333-3333-4333-8333-333333333333" };
  assert.equal(groupCatalogProducts([available, otherShop]).length, 2);
  const grocery = { ...available, category: "Grocery", subCategory: "Biscuits & Snacks" };
  assert.equal(groupCatalogProducts([grocery])[0].availableSizes, undefined);
});

test("catalog cards use Abaya imagery and saved fabric/sizes while other products keep their existing presentation", () => {
  const Card = loader({ ...common, "next/image": { __esModule: true, default: "mock-image" } })("components/products/product-card.tsx").ProductCard;
  const item = { ...product(), name: "Beadwork Abaya", availableSizes: ["52", "54"] };
  const abaya = renderToStaticMarkup(React.createElement(Card, { product: item }));
  assert.match(abaya, /data-product-presentation="abaya"/);
  assert.match(abaya, /Wedding collection/);
  assert.match(abaya, /Premium Nidha/);
  assert.match(abaya, /52 · 54/);
  assert.match(abaya, /United Arab Emirates/);
  const clothing = renderToStaticMarkup(React.createElement(Card, { product: { ...item, subCategory: "Women Clothing" } }));
  assert.match(clothing, /Imported from/);
  assert.match(clothing, /United Arab Emirates/);
  const grocery = renderToStaticMarkup(React.createElement(Card, { product: { ...item, category: "Grocery", subCategory: "Biscuits & Snacks" } }));
  assert.ok(!grocery.includes('data-product-presentation="abaya"'));
  assert.ok(!grocery.includes("Sizes"));
});

test("the public product route chooses the Abaya view and preserves price structured data and generic product pages", async () => {
  for (const [category, subCategory] of [["Fashion", "Abayas"], ["Fashion", "Women Clothing"], ["Grocery", "Biscuits & Snacks"]]) {
    const abaya = subCategory === "Abayas";
    const item = { ...product(), category, subCategory };
    const load = loader({ ...common,
      "@/lib/products/product-service": { getProductBySlug: async () => item },
      "@/lib/products/product-variant-service": { findProductVariants: async () => variants },
      "@/config/site": { siteConfig: { url: "https://example.com", socialImage: "/social.png" } },
      "next/navigation": { notFound() { throw new Error("NOT_FOUND"); }, permanentRedirect(path) { throw new Error(`REDIRECT:${path}`); } },
    });
    const getPath = load("lib/products/product-url.ts").getProductPath;
    const [categorySlug, subcategorySlug, productSlug] = getPath(item).split("/").slice(2);
    const Page = load("app/(store)/category/[categorySlug]/[subcategorySlug]/[productSlug]/page.tsx").default;
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ categorySlug, subcategorySlug, productSlug }) }));
    assert.equal(html.includes('data-product-presentation="abaya"'), abaya);
    assert.match(html, /"priceCurrency":"LKR","price":"10300.00"/);
    assert.match(html, /application\/ld\+json/);
    if (!abaya) assert.match(html, /everyday favourite/);
    if (category === "Fashion") {
      assert.match(html, /Import country/i);
      assert.match(html, /United Arab Emirates/);
    }
  }
});

test("customer colours are filtered by the exact size, and changing size links to a real combination", () => {
  const load = loader(common);
  const { clothingVariantOptions, clothingChoices } = load("lib/products/clothing-variants.ts");
  const Picker = load("components/products/clothing-variant-picker.tsx").default;
  const make = (size, colour, price = 10300, stock = 3) => ({ ...product(size, price, stock), id: `${size}-${colour}`,
    slug: `abaya-${size}-${colour.toLowerCase()}`, attributes: { ...product(size).attributes, variant_options: { size, colour } } });
  const maroon52 = make("52", "Maroon");
  const maroon54 = make("54", "Maroon");
  const green54 = make("54", "Green", 11400, 1);
  const variants = [maroon52, maroon54, green54].map(item => clothingVariantOptions(item, [])[0]);
  const choices52 = clothingChoices(clothingVariantOptions(maroon52, variants), maroon52.attributes.variant_options, maroon52.id);
  assert.deepEqual(choices52.colourChoices.map(item => item.colour), ["Maroon"]);
  const html52 = renderToStaticMarkup(React.createElement(Picker, { product: maroon52, variants }));
  assert.match(html52, /Colours for size 52/);
  assert.ok(!html52.includes('aria-label="Green, size 52'));
  const choices54 = clothingChoices(clothingVariantOptions(green54, variants), green54.attributes.variant_options, green54.id);
  assert.deepEqual(new Set(choices54.colourChoices.map(item => item.colour)), new Set(["Maroon", "Green"]));
  assert.equal(choices54.sizeChoices.find(item => item.size === "52").option.product.productId, maroon52.id);
  const View = load("components/products/abaya-product-view.tsx").default;
  const html54 = renderToStaticMarkup(React.createElement(View, { product: green54, variants }));
  assert.match(html54, /Colours for size 54/);
  assert.match(html54, /Green, size 54, Rs 11,400, 1 in stock/);
  assert.match(html54, /data-cart-product="54-Green" data-price="11400" data-stock="1"/);
});

test("a colour can be sold out while another colour in the same size remains available", () => {
  const load = loader(common);
  const { clothingVariantOptions, clothingChoices } = load("lib/products/clothing-variants.ts");
  const maroon = { ...product("52", 10300, 4), id: "maroon-52", attributes: { variant_options: { size: "52", colour: "Maroon" } } };
  const green = { ...product("52", 11400, 0), id: "green-52", attributes: { variant_options: { size: "52", colour: "Green" } } };
  const variants = [maroon, green].map(item => clothingVariantOptions(item, [])[0]);
  const choices = clothingChoices(clothingVariantOptions(green, variants), green.attributes.variant_options, green.id);
  assert.equal(choices.sizeChoices[0].inStock, true);
  assert.equal(choices.colourChoices.find(item => item.colour === "Green").option.product.stock, 0);
  const View = load("components/products/abaya-product-view.tsx").default;
  const html = renderToStaticMarkup(React.createElement(View, { product: green, variants }));
  assert.match(html, /data-cart-product="green-52" data-price="11400" data-stock="0" disabled/);
  assert.match(html, /Green, size 52, Rs 11,400, out of stock/);
});

test("the shared product-entry UI adds one colour with selected Abaya sizes at a time", async () => {
  const states = [], refs = [], effects = [];
  let stateIndex = 0, refIndex = 0, effectIndex = 0;
  const hooks = { ...React,
    useId: () => "variant-entry",
    useState(initial) {
      const index = stateIndex++;
      if (!(index in states)) states[index] = typeof initial === "function" ? initial() : initial;
      return [states[index], value => { states[index] = typeof value === "function" ? value(states[index]) : value; }];
    },
    useRef(initial) { const index = refIndex++; return refs[index] ??= { current: initial }; },
    useEffect(effect) { const index = effectIndex++; effects[index] ??= effect; },
  };
  const Component = loader({ react: hooks })("components/products/product-variant-fields.tsx").default;
  const render = () => { stateIndex = 0; refIndex = 0; effectIndex = 0; return Component({ initialPricing: { stock: 0 } }); };
  const nodes = root => !root || typeof root !== "object" ? [] : Array.isArray(root) ? root.flatMap(nodes) : [root, ...nodes(root.props?.children)];
  const text = node => node === null || node === undefined ? "" : typeof node !== "object" ? String(node)
    : Array.isArray(node) ? node.map(text).join("") : text(node.props?.children);
  const button = (tree, label) => nodes(tree).find(node => node.type === "button" && text(node).trim() === label);
  const field = (tree, key) => nodes(tree).find(node => node.props?.id === `variant-entry-value-${key}`);
  let tree = render();
  tree.props.ref.current = { closest: () => ({
    querySelector: () => ({ value: "TEST-SKU" }), elements: { namedItem: key => ({ value: key === "category" ? "Fashion" : "Abayas" }) },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
  }) };
  for (const effect of effects) effect();
  await Promise.resolve();
  tree = render();
  button(tree, "Product with variants").props.onClick();
  tree = render();
  assert(field(tree, "colour")); assert(field(tree, "size"));
  field(tree, "colour").props.onValueChange("Maroon");
  tree = render();
  button(tree, "+ 52").props.onClick();
  tree = render(); button(tree, "+ 54").props.onClick();
  tree = render(); button(tree, "Add sizes for this colour").props.onClick();
  tree = render();
  field(tree, "colour").props.onValueChange("Green");
  tree = render(); button(tree, "+ 54").props.onClick();
  tree = render(); button(tree, "Add sizes for this colour").props.onClick();
  tree = render();
  const rows = JSON.parse(nodes(tree).find(node => node.props?.name === "variantRows").props.value);
  assert.deepEqual(rows.map(row => row.values), [{ colour: "Maroon", size: "52" }, { colour: "Maroon", size: "54" }, { colour: "Green", size: "54" }]);
});
