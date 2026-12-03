const express = require("express");
const { z } = require("zod");
const controller = require("../controllers/listingController");
const auth = require("../middleware/authMiddleware");
const requireEmailVerified = require("../middleware/emailVerificationMiddleware");
const optionalAuth = require("../middleware/optionalAuthMiddleware");
const { hasShop } = require("../middleware/roleMiddleware");
const validate = require("../middleware/validateMiddleware");
const { listingImages } = require("../middleware/uploadMiddleware");
const { COLOR_VALUES } = require("../utils/listingColors");

const router = express.Router();

// The listing form is multipart, so booleans arrive as strings and
// `z.coerce.boolean()` would read "false" as true.
const zBooleanish = z
  .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
  .transform((value) => value === true || value === "true" || value === "1");

const listingBody = z.object({
  title: z.string().min(2).optional(),
  description: z.string().max(500).optional(),
  hashtags: z.any().optional(),
  category: z.string().optional(),
  subcategory: z.string().optional(),
  brand: z.string().optional(),
  size: z.string().optional(),
  gender: z.enum(["men", "women", "unisex", "kids"]).optional(),
  condition: z.enum(["excellent", "great", "good", "fair", "poor"]).optional(),
  color: z.enum(COLOR_VALUES).optional(),
  colors: z.preprocess((value) => {
    if (typeof value !== "string") return value;
    try { return JSON.parse(value); } catch { return value; }
  }, z.array(z.enum(COLOR_VALUES)).min(1).max(5)
    .refine((values) => new Set(values).size === values.length, "Choose distinct colors")
    .refine((values) => !values.includes("multi") || values.length === 1, "Multi must be selected alone")).optional(),
  attributes: z.any().optional(),
  type: z.enum(["retail", "wholesale"]).optional(),
  price: z.coerce.number().int().nonnegative().optional(),
  currency: z.string().optional(),
  quantity: z.coerce.number().int().positive().optional(),
  bulkMinQty: z.coerce.number().int().positive().optional(),
  bulkWeight: z.string().optional(),
  bargainingAllowed: zBooleanish.optional(),
  minAcceptablePrice: z.coerce.number().int().nonnegative().optional(),
  keptImages: z.any().optional(),
  keptImagesTouched: z.any().optional(),
  volumeDiscounts: z.any().optional(),
  visibility: z.enum(["marketplace", "event"]).optional(),
  status: z.enum(["active", "sold", "draft", "removed"]).optional(),
}).strict();

const myListingsQuerySchema = z.object({
  visibility: z.enum(["marketplace"]).optional(),
  status: z.enum(["active", "sold", "draft"]).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  search: z.string().trim().max(120).optional(),
  type: z.enum(["retail", "wholesale"]).optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
}).strict();

const availabilityQuerySchema = z.object({
  ids: z.string().min(1).transform((value) => value.split(",").filter(Boolean)).refine(
    (ids) => ids.length <= 50 && ids.every((id) => /^[a-f\d]{24}$/i.test(id)),
    "Provide up to 50 valid listing IDs",
  ),
}).strict();

router.get("/", optionalAuth, controller.listListings);
router.get("/shop/:shopId", controller.getShopListings);
router.get(
  "/availability",
  optionalAuth,
  validate(
    z.object({
      body: z.any().optional(),
      params: z.object({}),
      query: availabilityQuerySchema,
    }),
  ),
  controller.getListingAvailability,
);
router.get(
  "/me",
  auth,
  hasShop,
  validate(
    z.object({
      body: z.any().optional(),
      params: z.object({}),
      query: myListingsQuerySchema,
    }),
  ),
  controller.getMyListings,
);
router.get("/:id", optionalAuth, controller.getListing);
router.post(
  "/",
  auth,
  requireEmailVerified,
  hasShop,
  ...listingImages,
  validate(
    z.object({
      body: listingBody.extend({
        title: z.string().min(2),
        type: z.enum(["retail", "wholesale"]),
        price: z.coerce.number().int().nonnegative(),
        // Sellers have to make a deliberate call on haggling at post time.
        bargainingAllowed: zBooleanish,
      }),
      params: z.object({}),
      query: z.object({}),
    }),
  ),
  controller.createListing,
);
router.put(
  "/:id",
  auth,
  requireEmailVerified,
  hasShop,
  ...listingImages,
  validate(
    z.object({
      body: listingBody,
      params: z.object({ id: z.string().min(1) }),
      query: z.object({}),
    }),
  ),
  controller.updateListing,
);
router.delete("/:id", auth, hasShop, controller.deleteListing);

module.exports = router;
module.exports.listingBody = listingBody;
module.exports.myListingsQuerySchema = myListingsQuerySchema;
module.exports.availabilityQuerySchema = availabilityQuerySchema;
