const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

// Run the production handlers, with an explicit allowlist of in-memory imports.
// No real NextAuth, database, network or provider credentials are needed.
function load(file, imports) {
  const source = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  });
  const result = {};
  vm.compileFunction(outputText, ["exports", "require", "process"])(result, (id) => {
    assert.ok(Object.hasOwn(imports, id), `Unexpected import in ${file}: ${id}`);
    return imports[id];
  }, { env: {} });
  return result;
}

function fixture({ sub = "account-A", userModel = {} } = {}) {
  const destroyed = [];
  const mediaService = load("services/cloudinaryService.ts", {
    cloudinary: { v2: { config() {}, uploader: {
      async destroy(id) { destroyed.push(id); return { result: "ok" }; },
    } } },
  });
  const imports = {
    "next-auth/jwt": { getToken: async () => ({ sub }) },
    "@/services/cloudinaryService": mediaService,
    "@/lib/db/dbconnect": async () => {},
    "@/models/User": userModel,
  };
  return {
    destroyed,
    async request(file, req) {
      const res = {
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
      };
      await load(file, imports).default(req, res);
      return res;
    },
  };
}

const imageRoute = "pages/api/images/delete.ts";
const productRoute = "pages/api/user/products/[ean].ts";
const productsRoute = "pages/api/user/products/index.ts";

test("a signed-in account cannot physically delete an image by its public ID", async () => {
  const app = fixture();
  const res = await app.request(imageRoute, { method: "DELETE", body: "unowned-fixture" });
  assert.deepEqual(app.destroyed, []);
  assert.equal(res.statusCode, 403);
});

test("removing a saved product unlinks only that account's record; legacy media is retained", async () => {
  const accounts = {
    "account-A": { products: [{ ean: 123, public_id: "legacy-fixture" }] },
    "account-B": { products: [{ ean: 123, public_id: "legacy-fixture" }] },
  };
  const app = fixture({ userModel: {
    async findOne(filter) { return accounts[filter.provider_id]; },
    async updateOne(filter, { $pull }) {
      const account = accounts[filter.provider_id];
      const ean = $pull.products.ean;
      if (!account?.products.some(p => p.ean === ean)) return { matchedCount: 0 };
      account.products = account.products.filter(p => p.ean !== ean);
      return { matchedCount: 1 };
    },
  } });
  const res = await app.request(productRoute, { method: "DELETE", query: { ean: "123" } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(app.destroyed, []);
  assert.deepEqual(accounts["account-A"].products, []);
  assert.deepEqual(accounts["account-B"].products, [{ ean: 123, public_id: "legacy-fixture" }]);
});

test("adding a product with an image keeps its display URL, not a client-supplied media ID", async () => {
  const account = { products: [], async save() { return this; } };
  const app = fixture({ userModel: {
    async findOne(filter) { return filter.provider_id === "account-A" ? account : null; },
  } });
  const image = "https://example.test/photo.jpg";
  const res = await app.request(productsRoute, { method: "POST", body: {
    ean: "123", name: "Orange", image, public_id: "unverified-fixture", user_rating: 4,
  } });
  assert.equal(res.statusCode, 200);
  assert.equal(account.products.length, 1);
  assert.equal(account.products[0].image, image);
  assert.equal(account.products[0].user_rating, 4);
  assert.equal(account.products[0].public_id, undefined);
});

test("editing a product can detach its displayed image without setting a media ID", async () => {
  const writes = [];
  const app = fixture({ userModel: {
    async updateOne(filter, update) { writes.push({ filter, update }); return { matchedCount: 1 }; },
  } });
  const res = await app.request(productRoute, { method: "PUT", query: { ean: "123" }, body: {
    ean: "123", name: "Orange", image: "", public_id: "unverified-fixture", user_rating: 5,
  } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(app.destroyed, []);
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].filter, { provider_id: "account-A", "products.ean": 123 });
  const fields = writes[0].update.$set;
  assert.equal(fields["products.$.image"], "");
  assert.equal(fields["products.$.user_rating"], 5);
  assert.ok(!Object.hasOwn(fields, "products.$.public_id"));
});

test("user reads and account creation require a token subject, even if a session exists", async () => {
  for (const method of ["GET", "POST"]) {
    const unexpected = () => { throw new Error("account access without a subject"); };
    const handler = load("pages/api/user/index.ts", {
      "next-auth": { getServerSession: async () => ({ user: {} }) },
      "../auth/[...nextauth]": { authOptions: {} },
      "next-auth/jwt": { getToken: async () => null },
      "@/lib/db/dbconnect": unexpected,
      "@/services/userService": { findUserByProviderId: unexpected, createUser: unexpected },
    }).default;
    const res = {
      status(code) { this.statusCode = code; return this; },
      json() { return this; },
    };
    await handler({ method }, res);
    assert.equal(res.statusCode, 401);
  }
});

test("unauthenticated or unsupported image deletion requests are denied without contacting storage", async () => {
  const app = fixture({ sub: null });
  const denied = await app.request(imageRoute, { method: "DELETE", body: "fixture" });
  assert.equal(denied.statusCode, 401);
  const unsupported = await app.request(imageRoute, { method: "POST" });
  assert.equal(unsupported.statusCode, 405);
  assert.deepEqual(app.destroyed, []);
});

test("an account without the requested product cannot remove another account's record", async () => {
  // The target EAN exists only under account-B.
  const app = fixture({ userModel: {
    async updateOne(filter) {
      assert.deepEqual(filter, { provider_id: "account-A", "products.ean": 123 });
      return { matchedCount: 0 };
    },
  } });
  const res = await app.request(productRoute, { method: "DELETE", query: { ean: "123" } });
  assert.equal(res.statusCode, 404);
  assert.deepEqual(app.destroyed, []);
});
