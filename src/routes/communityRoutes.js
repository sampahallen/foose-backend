const express = require("express");
const { z } = require("zod");
const controller = require("../controllers/communityController");
const auth = require("../middleware/authMiddleware");
const optionalAuth = require("../middleware/optionalAuthMiddleware");
const validate = require("../middleware/validateMiddleware");
const { finspoImages, singleImage } = require("../middleware/uploadMiddleware");

const router = express.Router();

const eventTypes = ["online-pop-up", "in-person-pop-up", "online", "pop-up", "fair"];

const eventBody = z.object({
  title: z.string().min(2).optional(),
  description: z.string().max(60).optional(),
  date: z.string().min(1).optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  location: z.string().optional(),
  type: z.enum(eventTypes).optional(),
  status: z.enum(["upcoming", "ongoing", "past"]).optional(),
}).strict();

const galleryBody = z.object({
  caption: z.string().optional(),
  listingTags: z.string().max(12000).optional(),
  imageOrder: z.string().max(12000).optional(),
  tags: z.any().optional(),
}).strict();

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid resource id");
const commentBody = z.object({
  body: z.string().trim().min(1, "Comment is required").max(1000),
}).strict();
const commentPaginationQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
}).strict();
const galleryCommentParams = z.object({ id: objectId }).strict();
const galleryCommentReplyParams = z.object({
  commentId: objectId,
  id: objectId,
}).strict();

router.get("/events", controller.listEvents);
router.get("/events/me", auth, controller.listMyEvents);
router.get("/events/featured", controller.listFeaturedEvents);
router.get("/events/:id/manage", auth, controller.getManagedEvent);
router.post(
  "/events/:id/listings",
  auth,
  validate(
    z.object({
      body: z.object({ listingId: z.string().min(1) }).strict(),
      params: z.object({ id: z.string().min(1) }),
      query: z.object({}),
    }),
  ),
  controller.addEventListing,
);
router.delete(
  "/events/:id/listings/:listingId",
  auth,
  validate(
    z.object({
      body: z.any().optional(),
      params: z.object({ id: z.string().min(1), listingId: z.string().min(1) }),
      query: z.object({}),
    }),
  ),
  controller.removeEventListing,
);
router.get("/events/:id", controller.getEvent);
router.post(
  "/events",
  auth,
  ...singleImage("events", "coverImage"),
  validate(
    z.object({
      body: eventBody.extend({
        title: z.string().min(2),
        date: z.string().min(1),
        startTime: z.string().min(1),
        type: z.enum(eventTypes),
      }),
      params: z.object({}),
      query: z.object({}),
    }),
  ),
  controller.createEvent,
);
router.put(
  "/events/:id",
  auth,
  ...singleImage("events", "coverImage"),
  validate(
    z.object({
      body: eventBody,
      params: z.object({ id: z.string().min(1) }),
      query: z.object({}),
    }),
  ),
  controller.updateEvent,
);
router.delete("/events/:id", auth, controller.deleteEvent);
router.post("/events/:id/attend", auth, controller.toggleAttend);
router.get("/gallery", controller.listGallery);
router.get("/gallery/me/archived", auth, controller.listMyArchivedGallery);
router.get("/gallery/me", auth, controller.listMyGallery);
router.get("/gallery/following", auth, controller.listFollowingGallery);
router.get(
  "/gallery/:id/comments",
  optionalAuth,
  validate(
    z.object({
      body: z.any().optional(),
      params: galleryCommentParams,
      query: commentPaginationQuery,
    }),
  ),
  controller.listFinspoComments,
);
router.get(
  "/gallery/:id/comments/:commentId/context",
  optionalAuth,
  validate(
    z.object({
      body: z.any().optional(),
      params: galleryCommentReplyParams,
      query: z.object({}).strict(),
    }),
  ),
  controller.getFinspoCommentContext,
);
router.get(
  "/gallery/:id/comments/:commentId/replies",
  optionalAuth,
  validate(
    z.object({
      body: z.any().optional(),
      params: galleryCommentReplyParams,
      query: commentPaginationQuery,
    }),
  ),
  controller.listFinspoCommentReplies,
);
router.post(
  "/gallery/:id/comments",
  auth,
  validate(
    z.object({
      body: commentBody,
      params: galleryCommentParams,
      query: z.object({}).strict(),
    }),
  ),
  controller.createFinspoComment,
);
router.post(
  "/gallery/:id/comments/:commentId/replies",
  auth,
  validate(
    z.object({
      body: commentBody,
      params: galleryCommentReplyParams,
      query: z.object({}).strict(),
    }),
  ),
  controller.createFinspoCommentReply,
);
router.post(
  "/gallery/:id/comments/:commentId/like",
  auth,
  validate(
    z.object({
      body: z.object({}).strict().optional(),
      params: galleryCommentReplyParams,
      query: z.object({}).strict(),
    }),
  ),
  controller.toggleFinspoCommentLike,
);
router.get("/gallery/:id/like", auth, controller.getLikeStatus);
router.get("/gallery/:id/shop-the-look", optionalAuth, controller.getShopTheLook);
router.get("/gallery/:id", optionalAuth, controller.getGalleryPost);
router.post(
  "/gallery",
  auth,
  ...finspoImages,
  validate(
    z.object({
      body: galleryBody,
      params: z.object({}),
      query: z.object({}),
    }),
  ),
  controller.createGalleryPost,
);
router.put(
  "/gallery/:id",
  auth,
  ...finspoImages,
  validate(
    z.object({
      body: galleryBody,
      params: z.object({ id: z.string().min(1) }),
      query: z.object({}),
    }),
  ),
  controller.updateGalleryPost,
);
router.delete("/gallery/:id", auth, controller.deleteGalleryPost);
router.post("/gallery/:id/archive", auth, controller.archiveGalleryPost);
router.post("/gallery/:id/restore", auth, controller.restoreGalleryPost);
router.post("/gallery/:id/like", auth, controller.toggleLike);

module.exports = router;
