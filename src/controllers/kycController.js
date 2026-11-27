const { withTransaction } = require("../utils/withTransaction");
const { deletePrivateObject: deleteUploadedObject } = require("../config/s3");
const { correctionInputs } = require("../utils/kycCorrections");
const KYC = require("../models/KYC");
const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");
const httpError = require("../utils/httpError");
const { success } = require("../utils/apiResponse");
const { normalizePhone } = require("../utils/phone");

const firstFileUrl = (req, fieldName) => {
  const url = req.fileUrlMap?.[fieldName]?.[0];
  return url || undefined;
};

const submissionPayload = (req, existingKyc) => {
  const sameType = existingKyc?.idType === req.body.idType;
  const idImgUrl = firstFileUrl(req, "idImg") || (sameType && existingKyc?.idImgUrl);
  const idBackImgUrl = req.body.idType === "Passport" ? "" : firstFileUrl(req, "idBackImg") || (sameType && existingKyc?.idBackImgUrl);
  if (req.body.idType !== "Passport" && !idBackImgUrl) throw httpError(422, "Upload the back of your ID.");
  const selfieImgUrl = firstFileUrl(req, "selfie") || existingKyc?.selfieImgUrl;
  const phone = normalizePhone(req.body.phone || existingKyc?.phone || "");

  if (!idImgUrl || !selfieImgUrl) {
    throw httpError(
      422,
      "ID image and selfie are required. Upload both images (JPEG, PNG, or WebP), or when resubmitting after rejection you may omit a file to keep the previous image.",
    );
  }

  return {
    idType: req.body.idType,
    idNo: req.body.idNo,
    dob: req.body.dob,
    phone,
    phoneVerified: false,
    phoneOtpRequestedAt: undefined,
    phoneOtpVerifiedAt: undefined,
    idImgUrl,
    idBackImgUrl,
    selfieImgUrl,
    status: "pending",
    rejectionReason: "",
    submittedAt: new Date(),
    reviewedAt: undefined,
    reviewedBy: undefined,
  };
};

exports.submitKyc = asyncHandler(async (req, res) => {
  const existingKyc = await KYC.findOne({ userId: req.user.id });

  if (existingKyc?.status === "pending") {
    throw httpError(409, "KYC submission is already pending review");
  }

  if (existingKyc && existingKyc.status !== "not_submitted") {
    throw httpError(409, "Use PUT /api/kyc to resubmit KYC");
  }

  const payload = submissionPayload(req, existingKyc);
  const kyc = await KYC.findOneAndUpdate(
    { userId: req.user.id },
    {
      $set: payload,
      $setOnInsert: { userId: req.user.id },
      $inc: { submissionCount: 1 },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );

  await User.findByIdAndUpdate(req.user.id, {
    isKycVerified: false,
    kycId: kyc._id,
    ...(kyc.phone ? { phone: kyc.phone } : {}),
  });

  return success(res, { kyc }, "KYC submitted for review", 201);
});

exports.resubmitKyc = asyncHandler(async (req, res) => {
  const kyc = await KYC.findOne({ userId: req.user.id });

  if (!kyc) {
    throw httpError(404, "No KYC record found. Submit KYC first.");
  }

  if (kyc.status === "pending") {
    throw httpError(409, "KYC submission is already pending review");
  }

  if (kyc.correctionRequest?.fields.length) {
    throw httpError(409, "Use the requested corrections form to resubmit this verification.");
  }

  const updated = await KYC.findOneAndUpdate(
    { _id: kyc._id, status: kyc.status, "correctionRequest.fields.0": { $exists: false } },
    {
      $set: submissionPayload(req, kyc),
      $unset: { reviewedAt: 1, reviewedBy: 1, phoneOtpRequestedAt: 1, phoneOtpVerifiedAt: 1 },
      $inc: { submissionCount: 1 },
    },
    { new: true, runValidators: true },
  );
  if (!updated) throw httpError(409, "This verification changed. Reload and try again.");

  await User.findByIdAndUpdate(req.user.id, {
    isKycVerified: false,
    kycId: updated._id,
    ...(updated.phone ? { phone: updated.phone } : {}),
  });

  return success(res, { kyc: updated }, "KYC resubmitted for review");
});

exports.getMyKyc = asyncHandler(async (req, res) => {
  const kyc = await KYC.findOne({ userId: req.user.id });

  return success(
    res,
    {
      kyc: kyc || {
        userId: req.user.id,
        status: "not_submitted",
        submissionCount: 0,
      },
    },
    "KYC status loaded",
  );
});

exports.validateCorrections = asyncHandler(async (req, res, next) => {
  const kyc = await KYC.findOne({ userId: req.user.id });
  if (!kyc || kyc.status !== "rejected" || !kyc.correctionRequest?.fields.length ||
    kyc.submissionCount !== req.body.submissionCount) {
    throw httpError(409, "This correction request has changed. Reload your verification.");
  }
  const { values, files } = correctionInputs(kyc.correctionRequest.fields, req.body.idType || kyc.idType);
  const suppliedValues = Object.keys(req.body).filter((key) => key !== "submissionCount");
  const suppliedFiles = Object.keys(req.files || {});
  if (suppliedValues.length !== values.size || suppliedValues.some((key) => !values.has(key) || !req.body[key].trim()) ||
    suppliedFiles.length !== files.size || suppliedFiles.some((key) => !files.has(key))) {
    throw httpError(422, "Provide all requested corrections and only those corrections.");
  }
  if (values.has("phone") && !normalizePhone(req.body.phone)) throw httpError(422, "Enter a phone number.");
  req.kycCorrection = { kyc, values, files };
  next();
});

exports.submitCorrections = asyncHandler(async (req, res) => {
  const { kyc, values, files } = req.kycCorrection;
  const patch = { status: "pending", submittedAt: new Date(), rejectionReason: "" };
  const unset = { correctionRequest: 1, reviewedAt: 1, reviewedBy: 1 };
  for (const field of values) patch[field] = req.body[field].trim();
  for (const [field, property] of [["idImg", "idImgUrl"], ["idBackImg", "idBackImgUrl"], ["selfie", "selfieImgUrl"]]) {
    if (files.has(field)) patch[property] = firstFileUrl(req, field);
  }
  if (patch.idType === "Passport") patch.idBackImgUrl = "";
  if (values.has("phone")) {
    patch.phone = normalizePhone(patch.phone);
    if (patch.phone !== kyc.phone) {
      patch.phoneVerified = false;
      unset.phoneOtpRequestedAt = 1;
      unset.phoneOtpVerifiedAt = 1;
    }
  }

  let updated;
  try {
    updated = await withTransaction(async (session) => {
      const record = await KYC.findOneAndUpdate(
        { _id: kyc._id, status: "rejected", submissionCount: req.body.submissionCount, "correctionRequest.fields.0": { $exists: true } },
        { $set: patch, $unset: unset, $inc: { submissionCount: 1 } },
        { new: true, runValidators: true, session },
      );
      if (!record) throw httpError(409, "This correction request has changed. Reload your verification.");
      await User.findByIdAndUpdate(req.user.id, {
        isKycVerified: false,
        kycId: record._id,
        ...(values.has("phone") ? { phone: patch.phone } : {}),
      }, { session });
      return record;
    });
  } catch (error) {
    if (error.statusCode === 409) {
      // A competing submission won the update. These uploads were never attached.
      await Promise.allSettled((req.fileUploads || []).map(({ key }) => deleteUploadedObject(key)));
    }
    throw error;
  }

  return success(res, { kyc: updated }, "KYC corrections submitted");
});
