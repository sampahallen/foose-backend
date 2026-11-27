const httpError = require("./httpError");

const correctionFields = ["idNo", "dob", "phone", "idFront", "idBack", "selfie", "idDocument"];
const documentFields = ["idNo", "idFront", "idBack"];

function validateCorrectionFields(fields, idType) {
  if (new Set(fields).size !== fields.length ||
    (idType === "Passport" && fields.includes("idBack")) ||
    (fields.includes("idDocument") && fields.some((field) => documentFields.includes(field)))) {
    throw httpError(422, "Choose distinct corrections that apply to this document.");
  }
}

function correctionInputs(fields, idType) {
  const values = new Set(fields.filter((field) => ["idNo", "dob", "phone"].includes(field)));
  const files = new Set();
  if (fields.includes("idFront")) files.add("idImg");
  if (fields.includes("idBack")) files.add("idBackImg");
  if (fields.includes("selfie")) files.add("selfie");
  if (fields.includes("idDocument")) {
    values.add("idType");
    values.add("idNo");
    files.add("idImg");
    if (idType !== "Passport") files.add("idBackImg");
  }
  return { values, files };
}

module.exports = { correctionFields, validateCorrectionFields, correctionInputs };
