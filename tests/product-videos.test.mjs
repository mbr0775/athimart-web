import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createHmac } from "node:crypto";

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

const owner = "12345678-1234-4234-8234-123456789012";
const otherOwner = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const config = { cloudName: "athimart-test", apiKey: "test-key", apiSecret: "test-secret", preset: "signed-videos" };
const publicId = `athimart/product-videos/${owner}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`;
const version = Math.floor(Date.now() / 1000);
const video = { publicId, ownerId: owner, cloudName: config.cloudName, version,
  url: `https://res.cloudinary.com/${config.cloudName}/video/upload/v${version}/${publicId}.mp4`, bytes: 1024, duration: 12 };
const signed = { ...video, proof: createHmac("sha256", config.apiSecret).update(JSON.stringify(video)).digest("hex") };
const helpers = loader()("lib/products/product-video.ts");
const server = loader()("lib/storage/product-video-server.ts");

function configured() {
  Object.assign(process.env, { CLOUDINARY_CLOUD_NAME: config.cloudName, CLOUDINARY_API_KEY: config.apiKey,
    CLOUDINARY_API_SECRET: config.apiSecret, CLOUDINARY_VIDEO_UPLOAD_PRESET: config.preset });
}

test("only canonical, bounded MP4 references are playable", () => {
  assert.deepEqual(helpers.readProductVideo({ product_video: signed }), signed);
  for (const change of [{ url: "javascript:alert(1)" }, { url: "https://attacker.example/video.mp4" },
    { duration: 31 }, { duration: NaN }, { bytes: 0 }, { bytes: helpers.MAX_VIDEO_BYTES + 1 },
    { ownerId: otherOwner }, { cloudName: "../other" }, { version: 1.5 }, { proof: "forged" }]) {
    assert.equal(helpers.readProductVideo({ product_video: { ...signed, ...change } }), null);
  }
});

test("upload tickets bind the owner, generated asset and expiry without exposing the secret", () => {
  const ticket = server.videoUploadTicket(owner, config, 1000);
  assert.equal(server.validUploadTicket(ticket, owner, config.apiSecret, 1001), true);
  assert.equal(server.validUploadTicket(ticket, otherOwner, config.apiSecret, 1001), false);
  assert.equal(server.validUploadTicket({ ...ticket, publicId }, owner, config.apiSecret, 1001), false);
  assert.equal(server.validUploadTicket(ticket, owner, config.apiSecret, ticket.expires), false);
  assert.equal(ticket.parameters.overwrite, "false");
  assert.equal(ticket.parameters.allowed_formats, "mp4");
  assert.equal(JSON.stringify(ticket).includes(config.apiSecret), false);
});

test("new product saves reject forged videos, cross-account copies and pending uploads", () => {
  configured();
  const form = new FormData(); form.set("productVideo", JSON.stringify(signed));
  assert.equal(server.mergeProductVideo(form, {}, owner).error, "");
  assert.ok(server.mergeProductVideo(form, {}, otherOwner).error);
  form.set("productVideo", JSON.stringify({ ...signed, bytes: 123 }));
  assert.ok(server.mergeProductVideo(form, {}, owner).error);
  form.set("productVideo", "{invalid");
  assert.ok(server.mergeProductVideo(form, {}, owner).error);
  form.set("productVideoPending", "true");
  assert.match(server.mergeProductVideo(form, {}, owner).error, /Finish uploading/);
});

test("editing preserves unchanged existing videos, supports removal, and strips attribute injection", () => {
  configured();
  const form = new FormData();
  assert.deepEqual(server.mergeProductVideo(form, { Material: "Chiffon", product_video: signed }, owner).attributes, { Material: "Chiffon" });
  assert.deepEqual(server.mergeProductVideo(form, {}, otherOwner, { product_video: signed }).attributes.product_video, signed);
  form.set("productVideo", JSON.stringify(signed));
  assert.equal(server.mergeProductVideo(form, {}, otherOwner, { product_video: signed }).error, "");
  form.set("productVideo", "");
  assert.equal(server.mergeProductVideo(form, {}, owner, { product_video: signed }).attributes.product_video, undefined);
});

test("video metadata does not leak into customer specifications or editable JSON", () => {
  const load = loader();
  assert.deepEqual(load("lib/products/product-variants.ts").productSpecifications({ Material: "Chiffon", product_video: signed }), { Material: "Chiffon" });
  assert.equal(load("lib/products/product-listing-metadata.ts").customListingAttributes({}, { product_video: signed }).product_video, undefined);
  const rows = [{ attributes: { variant_options: { size: "52" }, Material: "Chiffon" } }, { attributes: { variant_options: { size: "54" } } }];
  const result = helpers.applyProductVideo(rows, { product_video: signed });
  assert.deepEqual(result.map(row => row.attributes.variant_options.size), ["52", "54"]);
  assert(result.every(row => row.attributes.product_video === signed));
  assert(helpers.applyProductVideo(result, {}).every(row => !row.attributes.product_video));
});

test("verification reads authoritative metadata, signs valid results and cleans up rejected uploads", async () => {
  const previousFetch = globalThis.fetch;
  const calls = [];
  let asset = { public_id: publicId, resource_type: "video", type: "upload", format: "mp4", bytes: 1024,
    duration: 12, version, codec: "h264", audio_codec: "aac" };
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return Response.json(url.includes("/destroy") ? { result: "ok" } : asset);
  };
  try {
    assert.deepEqual(await server.verifyUploadedVideo(publicId, owner, config), signed);
    assert.match(calls[0].url, /media_metadata=true/);
    assert.equal(calls[0].options.cache, "no-store");
    for (const change of [{ duration: 31 }, { bytes: helpers.MAX_VIDEO_BYTES + 1 }, { codec: "hevc" }, { audio_codec: "opus" }, { format: "webm" }]) {
      const original = asset; asset = { ...asset, ...change };
      await assert.rejects(server.verifyUploadedVideo(publicId, owner, config), /H.264/);
      assert.match(calls.at(-1).url, /video\/destroy$/);
      asset = original;
    }
    asset = { ...asset, codec: undefined, audio_codec: undefined, video_metadata: { video: { codec: "h264" }, audio: { codec: "aac" } } };
    assert.deepEqual(await server.verifyUploadedVideo(publicId, owner, config), signed);
  } finally { globalThis.fetch = previousFetch; }
});

function routeFor({ user = { id: owner }, role = "admin", profile = { role: "seller", seller_approval_status: "approved", is_blocked: false }, queryError = false } = {}) {
  const client = { auth: { getUser: async () => ({ data: { user } }) }, from(table) {
    const q = { select() { return q; }, eq() { return q; }, maybeSingle: async () => ({ data: table === "user_roles" ? { role } : profile, error: queryError ? new Error("denied") : null }) }; return q;
  } };
  return loader({ "@/lib/supabase/server": { createClient: async () => client } })("app/api/product-videos/route.ts");
}

test("only admins and approved unblocked sellers can request upload credentials", async () => {
  configured();
  for (const context of [{ role: "customer" }, { role: "admin" }, { role: "customer", profile: { role: "vendor", seller_approval_status: "approved", is_blocked: false } }]) {
    assert.equal((await routeFor(context).GET()).status, 200);
  }
  for (const context of [{ user: null }, { role: "customer", profile: { role: "customer" } },
    { role: "customer", profile: { role: "seller", seller_approval_status: "pending" } },
    { profile: { is_blocked: true } }, { queryError: true }]) {
    assert.equal((await routeFor(context).GET()).status, 403);
  }
});

test("cross-origin, expired and malformed API requests cannot authorize uploads", async () => {
  configured();
  const route = routeFor();
  const request = (body, origin = "https://www.athimart.com") => new Request("https://www.athimart.com/api/product-videos", {
    method: "POST", headers: { origin, "content-type": "application/json" }, body,
  });
  assert.equal((await route.POST(request('{"action":"sign"}', "https://attacker.example"))).status, 403);
  assert.equal((await route.POST(request("{broken"))).status, 400);
  assert.equal((await route.POST(request('{"action":"verify"}'))).status, 400);
  const response = await route.POST(request('{"action":"sign"}'));
  assert.equal(response.status, 200);
  assert.equal((await response.text()).includes(config.apiSecret), false);
  const previous = process.env.CLOUDINARY_API_SECRET;
  delete process.env.CLOUDINARY_API_SECRET;
  try {
    assert.deepEqual(await (await route.GET()).json(), { configured: false });
    assert.equal((await route.POST(request('{"action":"sign"}'))).status, 503);
  } finally { process.env.CLOUDINARY_API_SECRET = previous; }
});

test("the customer gallery keeps photos first and does not load their optional video on page load", () => {
  const passthrough = ({ children, ...props }) => React.createElement("div", Object.fromEntries(Object.entries(props).filter(([key]) => !["style", "initial", "animate", "exit", "transition"].includes(key))), children);
  const load = loader({ "next/image": { __esModule: true, default: () => null }, "motion/react": {
    AnimatePresence: passthrough, m: { div: passthrough }, useScroll: () => ({ scrollYProgress: { get: () => 0 } }),
    useMotionValue: () => ({ get: () => 0, set() {} }), useSpring: value => value, useTransform: () => 0, useMotionTemplate: () => "none",
  }, "@/lib/hooks/use-reduced-motion-preference": { useReducedMotionPreference: () => true } });
  const { ProductGallery } = load("components/products/product-gallery.tsx");
  const html = renderToStaticMarkup(React.createElement(ProductGallery, { images: ["https://example.com/abaya.jpg"], video: signed, productName: "Abaya", companyName: "Ayn", fallbackEmoji: "", discountPercent: 0 }));
  assert.match(html, /Show Abaya product video/);
  assert.doesNotMatch(html, /<video|autoplay|res.cloudinary.com/);
});

test("video-only product previews autoplay muted inline and offer retry if playback fails", () => {
  const harness = interactive("components/products/product-gallery.tsx", {
    "motion/react": { AnimatePresence: "div", m: { div: "div" }, useScroll: () => ({ scrollYProgress: { get: () => 0 } }),
      useMotionValue: () => ({ get: () => 0, set() {} }), useSpring: value => value, useTransform: () => 0, useMotionTemplate: () => "none" },
    "@/lib/hooks/use-reduced-motion-preference": { useReducedMotionPreference: () => true },
  });
  const props = { images: ["", "  "], video: signed, productName: "Abaya", companyName: "Ayn", fallbackEmoji: "", discountPercent: 0, presentation: "fashion" };
  const render = () => harness.render(harness.component.ProductGallery, props);
  let tree = render();
  const player = elements(tree, node => node.type === "video")[0];
  assert.equal(player.props.src, signed.url);
  for (const prop of ["autoPlay", "muted", "loop", "playsInline", "controls"]) assert.equal(player.props[prop], true, prop);
  assert.match(player.props.poster, /\.jpg$/);
  assert.equal(elements(tree, node => node.props?.children === "Product image unavailable").length, 0);
  assert.equal(elements(tree, node => node.props?.["aria-label"] === "Show Abaya product video")[0].props["aria-pressed"], true);
  player.props.onError();
  tree = render();
  assert.equal(elements(tree, node => node.props?.children === "Back to photos").length, 0);
  elements(tree, node => node.type === "button" && node.props.children === "Try video again")[0].props.onClick();
  assert.equal(elements(render(), node => node.type === "video").length, 1);
  props.video = null;
  tree = render();
  assert.equal(elements(tree, node => node.type === "video").length, 0);
  assert.equal(elements(tree, node => node.props?.children === "Product image unavailable").length, 1);
});

test("the product video replaces the placeholder when every photo fails to load", () => {
  const harness = interactive("components/products/product-gallery.tsx", {
    "next/image": { __esModule: true, default: "product-image" },
    "motion/react": { AnimatePresence: "div", m: { div: "div" }, useScroll: () => ({ scrollYProgress: { get: () => 0 } }),
      useMotionValue: () => ({ get: () => 0, set() {} }), useSpring: value => value, useTransform: () => 0, useMotionTemplate: () => "none" },
    "@/lib/hooks/use-reduced-motion-preference": { useReducedMotionPreference: () => true },
  });
  const props = { images: ["https://example.com/abaya.jpg"], video: signed, productName: "Abaya", companyName: "Ayn", fallbackEmoji: "", discountPercent: 0 };
  const render = () => harness.render(harness.component.ProductGallery, props);
  let tree = render();
  assert.equal(elements(tree, node => node.type === "video").length, 0);
  elements(tree, node => node.type === "product-image" && node.props.onError)[0].props.onError();
  tree = render();
  assert.equal(elements(tree, node => node.type === "video")[0].props.autoPlay, true);
});

function interactive(file, overrides = {}) {
  const state = [], refs = [], effects = [];
  let index = 0, refIndex = 0, effectIndex = 0;
  const react = { ...React,
    useEffect(effect, dependencies = []) {
      const i = effectIndex++, old = effects[i];
      if (!old || dependencies.some((value, position) => value !== old.dependencies[position])) effects[i] = { effect, dependencies, pending: true };
    }, useCallback: fn => fn, useMemo: fn => fn(), useId: () => "video-test",
    useRef(initial) { const i = refIndex++; return refs[i] ??= { current: initial }; },
    useState(initial) { const i = index++; if (!(i in state)) state[i] = typeof initial === "function" ? initial() : initial;
      return [state[i], value => { state[i] = typeof value === "function" ? value(state[i]) : value; }]; },
  };
  const component = loader({ ...overrides, react })(file);
  return { render(Component, props) { index = 0; refIndex = 0; effectIndex = 0; return Component(props); }, component,
    runEffects() { for (const effect of effects) if (effect.pending) { effect.pending = false; effect.effect(); } },
  };
}
function elements(tree, match) {
  if (!tree || typeof tree !== "object") return [];
  if (Array.isArray(tree)) return tree.flatMap(item => elements(item, match));
  return [...(match(tree) ? [tree] : []), ...elements(tree.props?.children, match)];
}

const cartItem = { productId: owner, slug: "embroidery-abaya", name: "Embroidery Abaya", companyName: "Ayn Abaya",
  category: "Fashion", subCategory: "Abayas", emoji: "", imageUrl: null, video: signed,
  unitPrice: 11500, quantity: 1, stock: 3, currencyCode: "LKR" };

test("cart persistence retains verified media and safely reads old or tampered cart entries", () => {
  const cart = loader()("lib/cart/cart-storage.ts");
  const previous = global.window;
  let stored = "";
  global.window = { localStorage: { getItem: () => stored, setItem: (_, value) => { stored = value; } } };
  try {
    cart.writeCart({ items: [cartItem] });
    assert.deepEqual(cart.readCart().items[0].video, signed);
    for (const value of [undefined, { ...signed, url: "https://attacker.example/video.mp4" }]) {
      stored = JSON.stringify({ items: [{ ...cartItem, video: value }] });
      const item = cart.readCart().items[0];
      assert.equal(item.video, null);
      assert.equal(item.unitPrice, 11500);
      assert.equal(item.quantity, 1);
    }
  } finally { global.window = previous; }
});

test("cart media refresh uses current active product media and exact colour photos", async () => {
  const calls = [];
  let response = { data: [{ id: owner, name: "Abaya", category: "Fashion", sub_category: "Abayas",
    image_urls: ["https://example.com/cream.jpg", "https://example.com/pink.jpg"],
    attributes: { product_video: signed, variant_options: { colour: "Pink", size: "54" },
      colour_image_map: { "https://example.com/cream.jpg": "Cream", "https://example.com/pink.jpg": "Pink" } } }], error: null };
  const query = { select() { return query; }, eq(key, value) { calls.push([key, value]); return query; },
    in(key, values) { calls.push([key, values]); return Promise.resolve(response); } };
  const actions = loader({ "@/lib/supabase/public-client": { publicSupabase: { from: () => query } } })("app/(store)/cart/actions.ts");
  const media = await actions.loadCartMedia([owner, otherOwner, owner, "invalid"]);
  assert.deepEqual(media[owner], { imageUrl: "https://example.com/pink.jpg", video: signed });
  assert.deepEqual(media[otherOwner], { imageUrl: null, video: null });
  assert(calls.some(([key, value]) => key === "is_active" && value === true));
  assert(calls.some(([key, value]) => key === "country_code" && value === "LK"));
  assert.deepEqual(calls.at(-1), ["id", [owner, otherOwner]]);
  response = { data: null, error: new Error("offline") };
  await assert.rejects(actions.loadCartMedia([owner]), /could not be refreshed/);
  assert.deepEqual(await actions.loadCartMedia(Array(101).fill(owner)), {});
});

test("colour and size cart options carry their own video, price and stock", () => {
  const { clothingVariantOptions } = loader()("lib/products/clothing-variants.ts");
  const product = { id: owner, slug: cartItem.slug, name: cartItem.name, companyName: cartItem.companyName,
    category: "Fashion", subCategory: "Abayas", imageUrls: [], emoji: "", prices: { LKR: 11500 }, stock: 3,
    attributes: { product_video: signed, variant_options: { size: "52", colour: "Cream" } } };
  const other = { label: "54 / Pink", values: { size: "54", colour: "Pink" },
    product: { ...cartItem, productId: otherOwner, video: null, unitPrice: 12000, stock: 0 } };
  const options = clothingVariantOptions(product, [other]);
  assert.deepEqual(options[0].product.video, signed);
  assert.equal(options[0].product.unitPrice, 11500);
  assert.equal(options[1].product.video, null);
  assert.equal(options[1].product.stock, 0);
  assert.equal(options[1].product.unitPrice, 12000);
});

const storefrontMocks = {
  "@/components/navigation/navigation-link": { __esModule: true, default: "a" },
  "next/image": { __esModule: true, default: props => {
    const imageProps = { ...props }; delete imageProps.fill; delete imageProps.priority;
    return React.createElement("img", imageProps);
  } },
  "@/lib/fonts": { editorialFont: { variable: "editorial" } },
};
const cardProduct = { id: owner, slug: cartItem.slug, name: cartItem.name, companyName: "Ayn Abaya", category: "Fashion", subCategory: "Abayas",
  prices: { LKR: 11500 }, originalPrices: { LKR: 11500 }, stock: 3, imageUrls: [], attributes: { product_video: signed }, discountPercent: 0 };

test("home and catalogue cards offer independent video controls without loading the video file", () => {
  const load = loader(storefrontMocks);
  const cases = [
    [load("components/products/product-card.tsx").ProductCard, { product: cardProduct }],
    [load("components/products/product-card.tsx").ProductCard, { product: cardProduct, variant: "default" }],
    [load("components/home/latest-products-section.tsx").default, { products: [cardProduct] }],
    [load("components/home/featured-products-carousel.tsx").FeaturedProductsCarousel, { products: [cardProduct] }],
    [load("components/home/product-discovery-section.tsx").default, { products: [cardProduct] }],
  ];
  for (const [Component, props] of cases) {
    const html = renderToStaticMarkup(React.createElement(Component, props));
    assert.match(html, /Play video for Embroidery Abaya/);
    assert.match(html, /so_0,c_limit,w_640,q_auto,f_jpg/);
    assert.doesNotMatch(html, /<video|autoplay|\.mp4/);
    assert.doesNotMatch(html, /<a\b[^>]*>(?:(?!<\/a>)[\s\S])*<button/);
  }
});

test("cart and checkout previews honour refreshed removal and do not nest a player button in a link", () => {
  const Image = loader(storefrontMocks)("components/cart/cart-product-image.tsx").default;
  const props = { item: cartItem, href: "/product", className: "image", fallbackClassName: "fallback" };
  const html = renderToStaticMarkup(React.createElement(Image, props));
  assert.match(html, /Play video for Embroidery Abaya/);
  assert.match(html, /data-compact="true"/);
  assert.doesNotMatch(html, /<a\b[^>]*>(?:(?!<\/a>)[\s\S])*<button/);
  const removed = renderToStaticMarkup(React.createElement(Image, { ...props, compact: true, media: { imageUrl: null, video: null } }));
  assert.doesNotMatch(removed, /Play video|cloudinary/);
  assert.match(removed, /Product image unavailable/);
});

test("preview opens only on click, handles playback failure and unmounts the player on close", () => {
  const previous = global.document;
  global.document = { body: {} };
  try {
    const harness = interactive("components/products/product-video-preview.tsx", { "react-dom": { createPortal: child => child } });
    const props = { video: signed, name: "Abaya" };
    const render = () => harness.render(harness.component.default, props);
    let tree = render();
    assert.equal(elements(tree, node => node.type === "video").length, 0);
    elements(tree, node => node.type === "button")[0].props.onClick({ preventDefault() {}, stopPropagation() {} });
    tree = render();
    const player = elements(tree, node => node.type === "video")[0];
    assert.equal(player.props.src, signed.url);
    assert.equal(player.props.controls, true);
    assert.equal(player.props.preload, "none");
    assert.match(player.props.poster, /\.jpg$/);
    player.props.onError();
    tree = render();
    assert.equal(elements(tree, node => node.props?.role === "status").length, 1);
    elements(tree, node => node.props?.["aria-label"] === "Close product video")[0].props.onClick();
    assert.equal(elements(render(), node => node.type === "dialog").length, 0);
  } finally { global.document = previous; }
});

test("choosing video mounts a controlled player and returning to a photo unmounts it", () => {
  const harness = interactive("components/products/product-gallery.tsx", {
    "motion/react": { AnimatePresence: "div", m: { div: "div" }, useScroll: () => ({ scrollYProgress: { get: () => 0 } }),
      useMotionValue: () => ({ get: () => 0, set() {} }), useSpring: value => value, useTransform: () => 0, useMotionTemplate: () => "none" },
    "@/lib/hooks/use-reduced-motion-preference": { useReducedMotionPreference: () => true },
  });
  const props = { images: ["https://example.com/abaya.jpg"], video: signed, productName: "Abaya", companyName: "Ayn", fallbackEmoji: "", discountPercent: 0 };
  const render = () => harness.render(harness.component.ProductGallery, props);
  let tree = render();
  elements(tree, node => node.props?.["aria-label"] === "Show Abaya product video")[0].props.onClick();
  tree = render();
  const player = elements(tree, node => node.type === "video")[0];
  assert.equal(player.props.src, signed.url);
  assert.equal(player.props.preload, "none");
  assert.equal(player.props.controls, true);
  assert.equal(player.props.playsInline, true);
  assert.equal(player.props.autoPlay, undefined);
  player.props.onError(); tree = render();
  assert.equal(elements(tree, node => node.props?.role === "status").length, 1);
  elements(tree, node => node.props?.["aria-label"] === "Show Abaya image 1")[0].props.onClick();
  assert.equal(elements(render(), node => node.type === "video").length, 0);
});

test("removing a saved video changes only the dedicated form reference", () => {
  const harness = interactive("components/products/product-video-uploader.tsx", { "react-dom": { useFormStatus: () => ({ pending: false }) } });
  const render = () => harness.render(harness.component.default, { initialAttributes: { product_video: signed } });
  let tree = render();
  assert.equal(JSON.parse(elements(tree, node => node.props?.name === "productVideo")[0].props.value).publicId, publicId);
  elements(tree, node => node.type === "button" && node.props.children === "Remove video")[0].props.onClick();
  tree = render();
  assert.equal(elements(tree, node => node.props?.name === "productVideo")[0].props.value, "");
  assert.equal(elements(tree, node => node.props?.name === "productVideoPending")[0].props.value, "false");
});

test("Save Draft uploads and verifies a selected video, then submits its receipt with the original button", async () => {
  const previous = { fetch: global.fetch, document: global.document, window: global.window, xhr: global.XMLHttpRequest };
  const listeners = new Map(), calls = [];
  const submitter = { name: "intent", value: "draft" };
  let h, tree, submitted;
  const props = {};
  const render = () => tree = h.render(h.component.default, props);
  const form = { isConnected: true, elements: { namedItem: name => ({ value: name === "category" ? "Fashion" : "Abayas" }) },
    addEventListener: (name, handler) => listeners.set(name, handler), removeEventListener() {},
    requestSubmit(button) {
      render();
      submitted = { button, video: JSON.parse(elements(tree, node => node.props?.name === "productVideo")[0].props.value),
        pending: elements(tree, node => node.props?.name === "productVideoPending")[0].props.value };
    },
  };
  global.window = { addEventListener() {}, removeEventListener() {} };
  global.document = { createElement: () => ({ duration: 9, preload: "", removeAttribute() {}, load() {},
    set src(value) { queueMicrotask(() => this.onloadedmetadata?.()); },
  }) };
  global.fetch = async (url, options) => {
    if (!options?.method) return Response.json({ configured: true });
    const body = JSON.parse(options.body); calls.push(body.action);
    return Response.json(body.action === "sign" ? server.videoUploadTicket(owner, config) : { video: signed });
  };
  global.XMLHttpRequest = class {
    upload = {}; status = 200;
    open() {} send(body) { calls.push(body.get("file").name); queueMicrotask(() => this.onload()); } abort() { this.onabort?.(); }
  };
  try {
    h = interactive("components/products/product-video-uploader.tsx", { "react-dom": { useFormStatus: () => ({ pending: false }), flushSync: fn => fn() } });
    render(); tree.props.ref.current = { closest: () => form };
    h.runEffects(); await new Promise(resolve => setImmediate(resolve)); render();
    const selection = elements(tree, node => node.props?.type === "file")[0];
    selection.props.onChange({ target: { files: [new File(["mp4 fixture"], "abaya.mp4", { type: "video/mp4" })] } });
    render();
    let prevented = false;
    const first = listeners.get("submit")({ submitter, preventDefault() { prevented = true; } });
    // A second Save click during upload must not start another upload or save.
    await listeners.get("submit")({ submitter, preventDefault() {} });
    await first;
    assert(prevented);
    assert.deepEqual(calls, ["sign", "abaya.mp4", "verify"]);
    assert.deepEqual(submitted, { button: submitter, video: signed, pending: "false" });
    assert.match(renderToStaticMarkup(tree), /1080 × 1440 px/);
    assert.match(renderToStaticMarkup(tree), /data-video-card-preview="abaya"/);
    calls.length = 0; submitted = null;
    elements(tree, node => node.props?.type === "file")[0].props.onChange({ target: { files: [new File(["replacement"], "replacement.mp4", { type: "video/mp4" })] } });
    render();
    const manual = elements(tree, node => node.type === "button" && node.props.children === "Upload video")[0].props.onClick();
    const saveWhileUploading = listeners.get("submit")({ submitter, preventDefault() {} });
    await Promise.all([manual, saveWhileUploading]);
    assert.deepEqual(calls, ["sign", "replacement.mp4", "verify"]);
    assert.deepEqual(submitted, { button: submitter, video: signed, pending: "false" });
  } finally { global.fetch = previous.fetch; global.document = previous.document; global.window = previous.window; global.XMLHttpRequest = previous.xhr; }
});

test("invalid video selection keeps the draft unsent and shows the actual upload error", async () => {
  const previous = { fetch: global.fetch, window: global.window };
  const listeners = new Map();
  let submitted = false;
  global.window = { addEventListener() {}, removeEventListener() {} };
  global.fetch = async () => Response.json({ configured: true });
  try {
    const h = interactive("components/products/product-video-uploader.tsx", { "react-dom": { useFormStatus: () => ({ pending: false }), flushSync: fn => fn() } });
    const render = () => h.render(h.component.default, {});
    let tree = render();
    tree.props.ref.current = { closest: () => ({ isConnected: true,
      elements: { namedItem: () => ({ value: "" }) },
      addEventListener: (name, handler) => listeners.set(name, handler), removeEventListener() {},
      requestSubmit() { submitted = true; },
    }) };
    h.runEffects(); await new Promise(resolve => setImmediate(resolve)); tree = render();
    elements(tree, node => node.props?.type === "file")[0].props.onChange({ target: { files: [new File(["bad"], "unsupported.mov", { type: "video/quicktime" })] } });
    tree = render();
    await listeners.get("submit")({ submitter: null, preventDefault() {} });
    tree = render();
    assert.equal(submitted, false);
    const html = renderToStaticMarkup(tree);
    assert.match(html, /Select an MP4 video no larger than 10 MB/);
    assert.doesNotMatch(html, /Upload or clear your selected video before saving/);
    assert.equal(elements(tree, node => node.props?.name === "productVideoPending")[0].props.value, "true");
    elements(tree, node => node.type === "button" && node.props.children === "Clear selected video")[0].props.onClick();
    assert.equal(elements(render(), node => node.props?.name === "productVideoPending")[0].props.value, "false");
  } finally { global.fetch = previous.fetch; global.window = previous.window; }
});

