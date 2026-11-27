const express = require("express");
const { z } = require("zod");
const { correctionFields } = require("../utils/kycCorrections");
const { STAFF_ROLE_KEYS } = require("../constants/roles");
const { USER_REPORT_REASONS, USER_REPORT_STATUSES } = require("../constants/userReports");
const controller = require("../controllers/adminController");
const auth = require("../middleware/authMiddleware");
const {
  canResolveDisputes,
  canReviewKyc,
  isSuperAdmin,
} = require("../middleware/roleMiddleware");
const validate = require("../middleware/validateMiddleware");

const router = express.Router();

router.use(auth);

router.get("/stats", isSuperAdmin, controller.stats);
router.get(
  "/analytics",
  isSuperAdmin,
  validate(
    z.object({
      body: z.object({}).optional().default({}),
      params: z.object({}),
      query: z.object({
        days: z.enum(["7", "14", "30"]).optional(),
      }),
    }),
  ),
  controller.analytics,
);
router.post(
  "/announcements",
  isSuperAdmin,
  validate(
    z.object({
      body: z.object({
        body: z.string().trim().max(1000).optional().default(""),
        link: z.string().trim().max(500).optional().default(""),
        title: z.string().trim().min(3).max(120),
      }).strict(),
      params: z.object({}),
      query: z.object({}),
    }),
  ),
  controller.createAnnouncement,
);
router.get(
  "/users",
  isSuperAdmin,
  validate(
    z.object({
      body: z.object({}).optional().default({}),
      params: z.object({}),
      query: z.object({
        limit: z.string().optional(),
        page: z.string().optional(),
        search: z.string().max(120).optional(),
      }),
    }),
  ),
  controller.users,
);
router.put(
  "/users/:userId/roles/:roleKey",
  isSuperAdmin,
  validate(
    z.object({
      body: z.object({}).optional().default({}),
      params: z.object({
        roleKey: z.enum([...STAFF_ROLE_KEYS]),
        userId: z.string().min(1),
      }),
      query: z.object({}),
    }),
  ),
  controller.promoteUser,
);
router.delete(
  "/users/:userId/roles/:roleKey",
  isSuperAdmin,
  validate(
    z.object({
      body: z.any().optional(),
      params: z.object({
        roleKey: z.enum([...STAFF_ROLE_KEYS]),
        userId: z.string().min(1),
      }),
      query: z.object({}),
    }),
  ),
  controller.demoteUser,
);
router.get("/kyc/pending", canReviewKyc, controller.pendingKyc);
for (const [status, handler] of [
  ["approved", controller.approvedKyc],
  ["rejected", controller.rejectedKyc],
]) {
  router.get(
    `/kyc/${status}`,
    canReviewKyc,
    validate(
      z.object({
        body: z.object({}).optional().default({}),
        params: z.object({}),
        query: z.object({
          idType: z.enum(["Ghana Card", "Passport", "Driving License"]).optional(),
          limit: z.string().optional(),
          page: z.string().optional(),
          phoneVerified: z.enum(["true", "false"]).optional(),
          reviewedWithin: z.enum(["7", "30", "90"]).optional(),
          search: z.string().max(120).optional(),
          sort: z.enum(["newest", "oldest"]).optional(),
        }),
      }),
    ),
    handler,
  );
}
router.get("/kyc/:kycId", canReviewKyc, controller.getKyc);
router.put("/kyc/:kycId/approve", canReviewKyc, validate(z.object({
  body: z.object({ submissionCount: z.number().int().nonnegative().optional() }).optional(),
  params: z.object({ kycId: z.string().min(1) }),
  query: z.object({}),
})), controller.approveKyc);
router.put(
  "/kyc/:kycId/reject",
  canReviewKyc,
  validate(
    z.object({
      body: z.object({
        fields: z.array(z.enum(correctionFields)).min(1).max(correctionFields.length),
        note: z.string().trim().max(1000).optional().default(""),
        submissionCount: z.number().int().nonnegative(),
      }).strict(),
      params: z.object({ kycId: z.string().min(1) }),
      query: z.object({}),
    }),
  ),
  controller.rejectKyc,
);
router.get("/listings/flagged", isSuperAdmin, controller.flaggedListings);
router.delete("/listings/:id", isSuperAdmin, controller.removeListing);
router.get("/disputes", canResolveDisputes, controller.disputes);
router.get(
  "/disputes/:orderId/bargains",
  canResolveDisputes,
  validate(
    z.object({
      body: z.any().optional(),
      params: z.object({ orderId: z.string().regex(/^[a-f\d]{24}$/i, "Provide a valid order id") }),
      query: z.object({}),
    }),
  ),
  controller.orderBargains,
);
router.put(
  "/disputes/:orderId/resolve",
  canResolveDisputes,
  validate(
    z.object({
      body: z.object({
        note: z.string().trim().min(10).max(1000),
        resolveFor: z.enum(["seller", "buyer"]),
      }).strict(),
      params: z.object({ orderId: z.string().min(1) }),
      query: z.object({}),
    }),
  ),
  controller.resolveDispute,
);
router.get(
  "/user-reports",
  isSuperAdmin,
  validate(
    z.object({
      body: z.object({}).optional().default({}),
      params: z.object({}),
      query: z.object({
        limit: z.string().optional(),
        page: z.string().optional(),
        reason: z.enum(USER_REPORT_REASONS).optional(),
        status: z.enum(USER_REPORT_STATUSES).optional(),
      }),
    }),
  ),
  controller.userReports,
);
router.get("/user-reports/:id", isSuperAdmin, controller.userReportDetail);
router.put(
  "/user-reports/:id/resolve",
  isSuperAdmin,
  validate(
    z.object({
      body: z.object({
        note: z.string().trim().max(2000).optional(),
        outcome: z.enum(["resolved", "dismissed"]),
      }).strict(),
      params: z.object({ id: z.string().min(1) }),
      query: z.object({}),
    }),
  ),
  controller.resolveUserReport,
);

module.exports = router;
