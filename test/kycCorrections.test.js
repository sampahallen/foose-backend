const assert = require("node:assert/strict");
const { test } = require("node:test");
const { correctionInputs, validateCorrectionFields } = require("../src/utils/kycCorrections");
const KYC = require("../src/models/KYC");
const User = require("../src/models/User");
const controller = require("../src/controllers/kycController");

const invoke = (handler, req) => new Promise((resolve, reject) => {
  handler(req, { status() { return this; }, json: resolve }, (error) => error ? reject(error) : resolve());
});

test("document correction options respect passport and overlapping selections", () => {
  assert.throws(() => validateCorrectionFields(["idBack"], "Passport"), { statusCode: 422 });
  assert.throws(() => validateCorrectionFields(["idDocument", "idNo"], "Ghana Card"), { statusCode: 422 });
  assert.throws(() => validateCorrectionFields(["selfie", "selfie"], "Ghana Card"), { statusCode: 422 });
  assert.doesNotThrow(() => validateCorrectionFields(["idDocument", "selfie"], "Passport"));
  assert.deepEqual([...correctionInputs(["idDocument"], "Passport").files], ["idImg"]);
  assert.deepEqual([...correctionInputs(["idDocument"], "Ghana Card").files], ["idImg", "idBackImg"]);
});

test("a selfie correction requires a fresh upload and preserves unrelated values", async (t) => {
  t.mock.method(KYC, "findOne", async () => ({
    _id: "example",
    status: "rejected",
    submissionCount: 2,
    correctionRequest: { fields: ["selfie"] },
  }));
  const request = { user: { id: "seller" }, body: { submissionCount: 2 } };
  await assert.rejects(invoke(controller.validateCorrections, request), { statusCode: 422 });
  await assert.rejects(invoke(controller.validateCorrections, { ...request, body: { submissionCount: 1 } }), { statusCode: 409 });
  request.files = { selfie: [{}] };
  await assert.rejects(invoke(controller.validateCorrections, { ...request, body: { ...request.body, phone: "0240000000" } }), { statusCode: 422 });
  await invoke(controller.validateCorrections, request);
  request.fileUrlMap = { selfie: ["local-s3-disabled://kyc/new-selfie"] };
  t.mock.method(KYC, "findOneAndUpdate", async (filter, update) => {
    assert.equal(filter.status, "rejected");
    assert.equal(filter.submissionCount, 2);
    assert.deepEqual(Object.keys(update.$set).sort(), ["rejectionReason", "selfieImgUrl", "status", "submittedAt"]);
    assert.equal(update.$unset.correctionRequest, 1);
    assert.equal(update.$inc.submissionCount, 1);
    return { _id: "example", status: "pending" };
  });
  t.mock.method(User, "findByIdAndUpdate", async (id, update) => {
    assert.equal(id, "seller");
    assert.deepEqual(update, { isKycVerified: false, kycId: "example" });
  });
  const result = await invoke(controller.submitCorrections, request);
  assert.equal(result.data.kyc.status, "pending");
});
