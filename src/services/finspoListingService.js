const DigiShop = require("../models/DigiShop");
const Listing = require("../models/Listing");
const httpError = require("../utils/httpError");

const eligibleListings = async (authorId, ids) => {
  if (!ids.length) return [];
  const shop = await DigiShop.findOne({ ownerId: authorId }).select("_id ownerId shopName").lean();
  if (!shop) return [];
  const listings = await Listing.find({
    _id: { $in: ids },
    shopId: shop._id,
    status: "active",
    type: "retail",
    visibility: { $ne: "event" },
  }).select("_id title price currency images status type").lean();
  return listings.map((listing) => ({ ...listing, shopId: shop }));
};

async function resolveListingTags(value, images, previous, authorId) {
  const retained = previous.filter((tag) => images.includes(tag.imageUrl));
  if (value === undefined) return retained;
  let entries;
  try {
    entries = JSON.parse(value);
  } catch {
    throw httpError(422, "Invalid listing tags");
  }
  if (!Array.isArray(entries) || entries.length > images.length * 5) {
    throw httpError(422, "Invalid listing tags");
  }
  const perPhoto = new Map();
  const tags = entries.map((entry) => {
    const { imageIndex, listingId, x, y } = entry || {};
    if (!Number.isInteger(imageIndex) || !images[imageIndex] ||
        typeof listingId !== "string" || !/^[a-f\d]{24}$/i.test(listingId) ||
        ![x, y].every((point) => Number.isFinite(point) && point >= 0 && point <= 1)) {
      throw httpError(422, "Invalid listing tag position or listing");
    }
    const imageUrl = images[imageIndex];
    const ids = perPhoto.get(imageUrl) || new Set();
    const id = listingId.toLowerCase();
    if (ids.size >= 5 || ids.has(id)) throw httpError(422, "Each photo supports up to five different listings");
    ids.add(id);
    perPhoto.set(imageUrl, ids);
    return { imageUrl, listingId: id, x, y };
  });
  const newIds = [...new Set(tags.filter((tag) => !retained.some((old) =>
    old.imageUrl === tag.imageUrl && String(old.listingId) === tag.listingId
  )).map((tag) => tag.listingId))];
  const eligible = await eligibleListings(authorId, newIds);
  if (eligible.length !== newIds.length) throw httpError(422, "Choose active retail listings from your shop");
  return tags;
}

module.exports = { eligibleListings, resolveListingTags };
