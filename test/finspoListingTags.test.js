const assert = require("node:assert/strict");
const test = require("node:test");
const { resolveListingTags } = require("../src/services/finspoListingService");

const listingId = "aaaaaaaaaaaaaaaaaaaaaaaa";
const firstTag = { imageUrl: "first", listingId, x: 0.25, y: 0.75 };

test("omitted tags follow retained photos and explicit empty tags clear them", async () => {
  assert.deepEqual(await resolveListingTags(undefined, ["second", "first"], [firstTag]), [firstTag]);
  assert.deepEqual(await resolveListingTags(undefined, ["second"], [firstTag]), []);
  assert.deepEqual(await resolveListingTags("[]", ["first"], [firstTag]), []);
});

test("tag positions resolve against the final photo order", async () => {
  const entries = [{ imageIndex: 1, listingId, x: 0.5, y: 0.25 }];
  assert.deepEqual(await resolveListingTags(JSON.stringify(entries), ["second", "first"], [firstTag]), [
    { ...firstTag, x: 0.5, y: 0.25 },
  ]);
});

test("invalid positions, references and duplicate pins are rejected", async () => {
  const entry = { imageIndex: 0, listingId, x: 0.5, y: 0.25 };
  for (const entries of [[{ ...entry, x: -1 }], [{ ...entry, imageIndex: 1 }], [entry, entry]]) {
    await assert.rejects(resolveListingTags(JSON.stringify(entries), ["first"], [firstTag]), { statusCode: 422 });
  }
});

test("new tags must resolve to active marketplace retail listings owned by the author's shop", async (context) => {
  const DigiShop = require("../src/models/DigiShop");
  const Listing = require("../src/models/Listing");
  const shop = { _id: "shop-id", ownerId: "author-id", shopName: "The shop" };
  const entry = { imageIndex: 0, listingId, x: 0.5, y: 0.25 };
  const shopLookup = context.mock.method(DigiShop, "findOne", () => ({
    select: () => ({ lean: async () => shop }),
  }));
  const listingLookup = context.mock.method(Listing, "find", () => ({
    select: () => ({ lean: async () => [] }),
  }));

  await assert.rejects(resolveListingTags(JSON.stringify([entry]), ["first"], [], shop.ownerId), { statusCode: 422 });
  assert.deepEqual(shopLookup.mock.calls[0].arguments[0], { ownerId: shop.ownerId });
  assert.deepEqual(listingLookup.mock.calls[0].arguments[0], {
    _id: { $in: [listingId] },
    shopId: shop._id,
    status: "active",
    type: "retail",
    visibility: { $ne: "event" },
  });
});
