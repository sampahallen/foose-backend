const mongoose = require("mongoose");
const { Schema } = mongoose;

const kycSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    idType: {
      type: String,
      enum: ["Ghana Card", "Passport", "Driving License"],
      required: true,
    },
    idNo: {
      type: String,
      required: true,
      trim: true,
    },
    dob: {
      type: String,
      required: true,
    },
    phone: {
      type: String,
      trim: true,
      default: "",
    },
    phoneVerified: {
      type: Boolean,
      default: false,
    },
    phoneOtpRequestedAt: Date,
    phoneOtpVerifiedAt: Date,
    idImgUrl: {
      type: String,
      required: true,
    },
    idBackImgUrl: { type: String },
    selfieImgUrl: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ["not_submitted", "pending", "approved", "rejected"],
      default: "not_submitted",
    },
    rejectionReason: {
      type: String,
      default: "",
    },
    correctionRequest: {
      type: new Schema({
        fields: { type: [String], enum: require("../utils/kycCorrections").correctionFields },
        note: { type: String, default: "" },
      }, { _id: false }),
      default: undefined,
    },
    submissionCount: {
      type: Number,
      default: 0,
    },
    submittedAt: Date,
    reviewedAt: Date,
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model("KYC", kycSchema);
