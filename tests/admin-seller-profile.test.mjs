import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";
import sharp from "sharp";
import { PGlite } from "@electric-sql/pglite";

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

const admin = "11111111-1111-4111-8111-111111111111";
const seller = "22222222-2222-4222-8222-222222222222";
const customer = "33333333-3333-4333-8333-333333333333";
const pending = "44444444-4444-4444-8444-444444444444";
const blocked = "55555555-5555-4555-8555-555555555555";
const origin = "https://example.supabase.co";
const oldPath = `${seller}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp`;

function form() {
  const input = new FormData();
  for (const [key, value] of Object.entries({
    fullName: "  Updated Abaya Shop  ", photoMode: "keep", phone: "+94 77 123 4567",
    address_line1: "123 Example Road", address_line2: "", city: "Colombo", state: "Western", postal_code: "00100", country: "Sri Lanka",
    id: admin, sellerId: customer, role: "admin", email: "forged@example.com", is_blocked: "false", seller_approval_status: "approved",
  })) input.set(key, value);
  return input;
}

function harness(options = {}) {
  const calls = [];
  let uploaded;
  const row = {
    id: seller, role: "vendor", seller_approval_status: "approved", is_blocked: true,
    full_name: "Old Abaya Shop", avatar_url: `${origin}/storage/v1/object/public/profile-avatars/${oldPath}`,
    ...options.profile,
  };
  const bucket = {
    async upload(objectPath, body) { calls.push(["upload", objectPath, body]); uploaded = body; return { error: options.uploadError ? { message: "denied" } : null }; },
    async download() { return { data: options.corrupt ? new Blob(["corrupt"]) : uploaded, error: null }; },
    getPublicUrl: objectPath => ({ data: { publicUrl: `${origin}/storage/v1/object/public/profile-avatars/${objectPath}` } }),
    async remove(paths) { calls.push(["remove", paths]); return { error: null }; },
  };
  const client = {
    storage: { from: () => bucket },
    from(table) {
      assert.equal(table, "profiles");
      let update;
      const filters = [];
      const query = {
        select() { return query; },
        eq(key, value) { filters.push([key, value]); return query; },
        in(key, values) { filters.push([key, values]); return query; },
        update(changes) { calls.push(["update", changes]); update = changes; return query; },
        async maybeSingle() {
          calls.push(["filters", filters]);
          const matches = !options.missing && filters.every(([key, value]) => Array.isArray(value) ? value.includes(row[key]) : value === row[key]);
          return { data: matches && !(update && options.saveError) ? row : null, error: update && options.saveError ? { message: "denied" } : null };
        },
      };
      return query;
    },
  };
  const overrides = {
    "@/lib/auth/admin": { async getCurrentAdmin() { calls.push(["admin"]); if (options.notAdmin) throw new Error("FORBIDDEN"); return { user: { id: admin } }; } },
    "@/lib/supabase/server": { async createClient() { calls.push(["client"]); return client; } },
    "next/cache": { revalidatePath: (...args) => calls.push(["revalidate", ...args]) },
  };
  const actions = loadModule("app/(admin)/admin/sellers/[sellerId]/edit/actions.ts", overrides);
  const service = loadModule("lib/admin/seller-profile-service.ts", overrides);
  return { calls, save: input => actions.saveAdminSellerProfile(seller, input), ...service };
}

test("admin saves only the selected seller's allowed profile fields, including blocked sellers", async () => {
  const db = harness();
  assert((await db.save(form())).success);
  assert.equal(db.calls[0][0], "admin");
  const payload = db.calls.find(call => call[0] === "update")[1];
  assert.equal(payload.full_name, "Updated Abaya Shop");
  assert.equal(payload.address_line2, null);
  assert.equal(payload.phone, "+94 77 123 4567");
  for (const key of ["role", "id", "email", "is_blocked", "seller_approval_status", "avatar_url"]) assert(!Object.hasOwn(payload, key));
  for (const [, filters] of db.calls.filter(call => call[0] === "filters")) {
    assert(filters.some(([key, value]) => key === "id" && value === seller));
    assert(filters.some(([key, value]) => key === "seller_approval_status" && value === "approved"));
  }
  assert(db.calls.some(call => call[0] === "revalidate" && call[1] === `/shops/${seller}`));
  assert(!db.calls.some(call => call[0] === "upload"));
});

test("non-admins and non-seller, pending or missing targets cannot read or edit seller profiles", async () => {
  const forbidden = harness({ notAdmin: true });
  await assert.rejects(forbidden.save(form()), /FORBIDDEN/);
  assert(!forbidden.calls.some(call => call[0] === "client"));
  await assert.rejects(forbidden.getAdminSellerProfile(seller), /FORBIDDEN/);
  for (const options of [{ profile: { role: "customer" } }, { profile: { seller_approval_status: "pending" } }, { missing: true }]) {
    const db = harness(options);
    assert.equal(await db.getAdminSellerProfile(seller), null);
    assert(!(await db.save(form())).success);
    assert(!db.calls.some(call => call[0] === "update" || call[0] === "upload"));
  }
});

test("invalid fields, forged photo modes and corrupt image data never write a profile", async () => {
  for (const [name, value] of [["fullName", "x"], ["phone", "invalid phone"], ["city", "x".repeat(101)], ["photoMode", "google"]]) {
    const db = harness();
    const input = form(); input.set(name, value);
    assert(!(await db.save(input)).success);
    assert(!db.calls.some(call => call[0] === "update"));
  }
  const db = harness();
  const input = form(); input.set("photoMode", "upload"); input.set("photo", new File(["invalid"], "bad.png", { type: "image/png" }));
  assert(!(await db.save(input)).success);
  assert(!db.calls.some(call => call[0] === "upload"));
});

test("admin photo uploads use the seller's folder, verify actual image bytes and then replace the old photo", async () => {
  const previous = process.env.NEXT_PUBLIC_SUPABASE_URL;
  process.env.NEXT_PUBLIC_SUPABASE_URL = origin;
  try {
    const db = harness();
    const input = form(); input.set("photoMode", "upload");
    const png = await sharp({ create: { width: 24, height: 40, channels: 3, background: "#455039" } }).png().toBuffer();
    input.set("photo", new File([png], "shop.png", { type: "image/png" }));
    assert((await db.save(input)).success);
    const [, objectPath, body] = db.calls.find(call => call[0] === "upload");
    assert(objectPath.startsWith(`${seller}/`));
    const metadata = await sharp(Buffer.from(await body.arrayBuffer())).metadata();
    assert.equal(metadata.format, "webp"); assert.equal(metadata.width, 512); assert.equal(metadata.height, 512);
    const saved = db.calls.find(call => call[0] === "update")[1];
    assert.equal(saved.avatar_url, `${origin}/storage/v1/object/public/profile-avatars/${objectPath}`);
    assert.deepEqual(db.calls.find(call => call[0] === "remove")[1], [oldPath]);
    assert(db.calls.findIndex(call => call[0] === "update") < db.calls.findIndex(call => call[0] === "remove"));
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previous;
  }
});

test("failed updates and corrupt uploads keep the previous photo and clean up only the new upload", async () => {
  for (const options of [{ saveError: true }, { corrupt: true }]) {
    const db = harness(options);
    const result = await db.persistAdminSellerProfile(seller, { full_name: "Updated" }, { bytes: new Uint8Array([1, 2, 3]), filename: "new.webp" });
    assert(!result.success);
    assert.deepEqual(db.calls.find(call => call[0] === "remove")[1], [`${seller}/new.webp`]);
  }
});

test("database policies allow only verified admins to edit approved sellers and their own avatar folders", async () => {
  const db = await PGlite.create();
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth; create schema storage;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema public,auth,storage to authenticated;
      create table public.user_roles(user_id uuid,role text);
      create table public.profiles(id uuid primary key,full_name text,avatar_url text,email text,role text,seller_approval_status text,is_blocked boolean,
        phone text,address_line1 text,address_line2 text,city text,state text,postal_code text,country text,updated_at timestamptz);
      create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
      alter table public.profiles enable row level security;
      alter table public.user_roles enable row level security;
      alter table storage.objects enable row level security;
      grant select,insert,delete on storage.objects to authenticated;
      insert into public.user_roles values ('${admin}','admin'),('${customer}','customer');
      insert into public.profiles(id,full_name,role,seller_approval_status,is_blocked) values
        ('${admin}','Admin','admin',null,false),('${seller}','Seller','vendor','approved',false),
        ('${customer}','Customer','customer',null,false),('${pending}','Pending','seller','pending',false),('${blocked}','Blocked','seller','approved',true);
      create table public.products(vendor_id uuid,seller_name text,seller_type text);
      insert into public.products values ('${seller}','Seller','individual');
      create policy existing_owner_read on public.profiles for select to authenticated using (id=(select auth.uid()));
      create policy existing_owner_update on public.profiles for update to authenticated using (id=(select auth.uid())) with check (id=(select auth.uid()));
      create policy existing_avatar_insert_own on storage.objects for insert to authenticated
        with check (bucket_id='profile-avatars' and split_part(name,'/',1)=(select auth.uid())::text);
    `);
    // Include the existing name-sync trigger so admin updates also refresh the
    // attribution on products without rewriting order purchase snapshots.
    await db.exec(fs.readFileSync(new URL("../supabase/migrations/20261114023304_enforce_product_seller_identity.sql", import.meta.url), "utf8"));
    const migration = fs.readFileSync(new URL("../supabase/migrations/20261209090000_admin_seller_profile_editing.sql", import.meta.url), "utf8");
    await db.exec(migration);
    await db.exec(migration); // Reapplying this focused migration is safe.
    const asUser = (actor, action) => db.transaction(async tx => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [actor]);
      await tx.exec("set local role authenticated");
      return action(tx);
    });
    const rename = (actor, target) => asUser(actor, tx => tx.query("update public.profiles set full_name='Updated shop' where id=$1 returning id", [target]));
    assert.equal((await rename(admin, seller)).rows.length, 1);
    assert.equal((await db.query("select seller_name from public.products where vendor_id=$1", [seller])).rows[0].seller_name, "Updated shop");
    assert.equal((await rename(admin, blocked)).rows.length, 1);
    assert.equal((await db.query("select is_blocked from public.profiles where id=$1", [blocked])).rows[0].is_blocked, true);
    assert.equal((await rename(admin, customer)).rows.length, 0);
    assert.equal((await rename(admin, pending)).rows.length, 0);
    assert.equal((await rename(customer, seller)).rows.length, 0);
    assert.equal((await rename(customer, customer)).rows.length, 1); // Existing self-service still works.
    assert.equal((await asUser(customer, tx => tx.query("select id from public.profiles where id=$1", [seller]))).rows.length, 0);
    await assert.rejects(asUser(customer, tx => tx.exec(`update public.profiles set role='admin' where id='${customer}'`)), /permission denied/i);
    const upload = (actor, target, bucket = "profile-avatars") => asUser(actor, tx => tx.query("insert into storage.objects(bucket_id,name) values ($1,$2)", [bucket, `${target}/new.webp`]));
    await upload(admin, seller);
    await upload(admin, blocked);
    await upload(customer, customer); // Existing owner folder access remains.
    await assert.rejects(upload(customer, seller), /row-level security/i);
    await assert.rejects(upload(seller, blocked), /row-level security/i);
    await assert.rejects(upload(admin, customer), /row-level security/i);
    await assert.rejects(upload(admin, seller, "product-images"), /row-level security/i);
    assert.equal((await asUser(admin, tx => tx.query("select name from storage.objects where name=$1", [`${seller}/new.webp`]))).rows.length, 1);
    assert.equal((await asUser(customer, tx => tx.query("delete from storage.objects where name=$1 returning id", [`${seller}/new.webp`]))).rows.length, 0);
    assert.equal((await asUser(admin, tx => tx.query("delete from storage.objects where name=$1 returning id", [`${seller}/new.webp`]))).rows.length, 1);
  } finally {
    await db.close();
  }
});
