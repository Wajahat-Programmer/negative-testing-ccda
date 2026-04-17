const xpath = require("xpath");
const { XMLSerializer } = require("@xmldom/xmldom");
const {
  ALLOWED_VALUES,
  CODE_SYSTEMS,
  DOCUMENT_RULES,
  SECTION_RULES,
  TEMPLATE_ROOTS,
} = require("../rules/catalog");

const select = xpath.useNamespaces({
  hl7: "urn:hl7-org:v3",
});

const serializer = new XMLSerializer();

function selectNodes(expression, node) {
  const result = select(expression, node);
  return Array.isArray(result) ? result : result ? [result] : [];
}

function selectNode(expression, node) {
  return selectNodes(expression, node)[0] || null;
}

function stringValue(expression, node) {
  try {
    const value = select(`string(${expression})`, node);
    return typeof value === "string" ? value.trim() : String(value || "").trim();
  } catch {
    return "";
  }
}

function booleanValue(expression, node) {
  try {
    return Boolean(select(`boolean(${expression})`, node));
  } catch {
    return false;
  }
}

function hasTemplateRoot(node, root) {
  return booleanValue(`hl7:templateId[@root='${root}']`, node);
}

function serializeSnippet(node) {
  if (!node) {
    return null;
  }

  return serializer.serializeToString(node).replace(/\s+/g, " ").trim().slice(0, 240);
}

function makeError(ruleId, message, location, node) {
  return {
    category: "rule",
    ruleId,
    message,
    location,
    snippet: serializeSnippet(node),
  };
}

function isValidDateTimeValue(value) {
  return /^\d{8}(\d{2}(\d{2}(\d{2}(\.\d{1,4})?)?)?([+\-]\d{4})?)?$/.test(value);
}

function isValidOid(value) {
  return /^\d+(\.\d+)+$/.test(value);
}

function isValidDocumentLanguage(value) {
  return /^[a-z]{2}(-[A-Z]{2})?$/.test(value);
}

function isValidPreferredLanguage(value) {
  return /^[a-z]{2,3}(-[A-Z]{2})?$/.test(value);
}

function isLikelyRaceCode(value) {
  return /^\d{4}-\d$/.test(value);
}

function resolveDocumentRule(document) {
  return (
    DOCUMENT_RULES.find((rule) =>
      booleanValue(
        `/hl7:ClinicalDocument/hl7:templateId[@root='${rule.documentTemplateRoot}']`,
        document,
      ),
    ) || null
  );
}

function getCandidateSections(document, sectionRule) {
  const sections = selectNodes("//hl7:section", document);

  return sections.filter((section) => {
    const title = stringValue("hl7:title", section);
    const code = stringValue("hl7:code/@code", section);

    return (
      hasTemplateRoot(section, sectionRule.requiredTemplateRoot) ||
      code === sectionRule.expectedCode ||
      sectionRule.titlePattern.test(title)
    );
  });
}

function validateTypeId(document, errors) {
  const typeId = selectNode("/hl7:ClinicalDocument/hl7:typeId", document);

  if (!typeId) {
    errors.push(
      makeError("document.typeId.missing", "ClinicalDocument is missing the required typeId element.", "document/typeId", document.documentElement),
    );
    return;
  }

  const root = stringValue("@root", typeId);
  const extension = stringValue("@extension", typeId);

  if (root !== "2.16.840.1.113883.1.3") {
    errors.push(
      makeError(
        "document.typeId.root",
        `typeId/@root must be 2.16.840.1.113883.1.3 but found ${root || "empty"}.`,
        "document/typeId/@root",
        typeId,
      ),
    );
  }

  if (extension !== "POCD_HD000040") {
    errors.push(
      makeError(
        "document.typeId.extension",
        `typeId/@extension must be POCD_HD000040 but found ${extension || "empty"}.`,
        "document/typeId/@extension",
        typeId,
      ),
    );
  }
}

function validateDocumentCode(document, errors) {
  const documentRule = resolveDocumentRule(document);
  const codeNode = selectNode("/hl7:ClinicalDocument/hl7:code", document);

  if (!codeNode) {
    errors.push(
      makeError("document.code.missing", "ClinicalDocument is missing the required document code element.", "document/code", document.documentElement),
    );
    return;
  }

  if (!documentRule) {
    return;
  }

  const code = stringValue("@code", codeNode);
  const codeSystem = stringValue("@codeSystem", codeNode);

  if (codeSystem !== documentRule.expectedCodeSystem) {
    errors.push(
      makeError(
        "document.code.codeSystem",
        `${documentRule.label} document code must use codeSystem ${documentRule.expectedCodeSystem} but found ${codeSystem || "empty"}.`,
        "document/code/@codeSystem",
        codeNode,
      ),
    );
  }

  if (code !== documentRule.expectedCode) {
    errors.push(
      makeError(
        "document.code.value",
        `${documentRule.label} document code must be ${documentRule.expectedCode} but found ${code || "empty"}.`,
        "document/code/@code",
        codeNode,
      ),
    );
  }
}

function validateDocumentEffectiveTime(document, errors) {
  const effectiveTime = selectNode("/hl7:ClinicalDocument/hl7:effectiveTime", document);

  if (!effectiveTime) {
    errors.push(
      makeError("document.effectiveTime.missing", "ClinicalDocument is missing effectiveTime.", "document/effectiveTime", document.documentElement),
    );
    return;
  }

  const value = stringValue("@value", effectiveTime);
  if (!value || !isValidDateTimeValue(value)) {
    errors.push(
      makeError(
        "document.effectiveTime.format",
        `effectiveTime/@value must be a CDA timestamp but found ${value || "empty"}.`,
        "document/effectiveTime/@value",
        effectiveTime,
      ),
    );
  }
}

function validateConfidentialityCode(document, errors) {
  const confidentialityCode = selectNode("/hl7:ClinicalDocument/hl7:confidentialityCode", document);
  if (!confidentialityCode) {
    return;
  }

  const code = stringValue("@code", confidentialityCode);
  const codeSystem = stringValue("@codeSystem", confidentialityCode);

  if (codeSystem !== CODE_SYSTEMS.confidentiality) {
    errors.push(
      makeError(
        "document.confidentiality.codeSystem",
        `confidentialityCode must use codeSystem ${CODE_SYSTEMS.confidentiality} but found ${codeSystem || "empty"}.`,
        "document/confidentialityCode/@codeSystem",
        confidentialityCode,
      ),
    );
  }

  if (!ALLOWED_VALUES.confidentialityCodes.has(code)) {
    errors.push(
      makeError(
        "document.confidentiality.code",
        `confidentialityCode/@code must be one of ${Array.from(ALLOWED_VALUES.confidentialityCodes).join(", ")} but found ${code || "empty"}.`,
        "document/confidentialityCode/@code",
        confidentialityCode,
      ),
    );
  }
}

function validateDocumentLanguage(document, errors) {
  const languageCode = selectNode("/hl7:ClinicalDocument/hl7:languageCode", document);
  if (!languageCode) {
    return;
  }

  const code = stringValue("@code", languageCode);
  if (!isValidDocumentLanguage(code)) {
    errors.push(
      makeError(
        "document.language.code",
        `document languageCode/@code must look like en-US or en but found ${code || "empty"}.`,
        "document/languageCode/@code",
        languageCode,
      ),
    );
  }
}

function validatePatientNames(document, errors) {
  const names = selectNodes(
    "/hl7:ClinicalDocument/hl7:recordTarget/hl7:patientRole/hl7:patient/hl7:name",
    document,
  );

  if (names.length === 0) {
    errors.push(
      makeError(
        "patient.name.missing",
        "recordTarget/patientRole/patient is missing a name element.",
        "patient/name",
        document.documentElement,
      ),
    );
    return;
  }

  const primaryName =
    names.find((nameNode) => stringValue("@use", nameNode) === "L") || names[0];

  const primaryGiven = selectNodes("./hl7:given", primaryName).map((node) => node.textContent.trim()).filter(Boolean);
  const primaryFamily = selectNodes("./hl7:family", primaryName).map((node) => node.textContent.trim()).filter(Boolean);

  if (primaryGiven.length === 0) {
    errors.push(
      makeError(
        "patient.name.given",
        "The primary patient name must contain at least one non-empty given element.",
        "patient/name/given",
        primaryName,
      ),
    );
  }

  if (primaryFamily.length === 0) {
    errors.push(
      makeError(
        "patient.name.family",
        "The primary patient name must contain a non-empty family element.",
        "patient/name/family",
        primaryName,
      ),
    );
  }

  for (const nameNode of names) {
    const parts = selectNodes("./hl7:given | ./hl7:family | ./hl7:prefix | ./hl7:suffix", nameNode);
    for (const part of parts) {
      const value = part.textContent.trim();
      if (!value) {
        errors.push(
          makeError(
            "patient.name.part.empty",
            `Patient name part ${part.localName} must not be empty.`,
            `patient/name/${part.localName}`,
            part,
          ),
        );
      }
    }
  }
}

function validateAdministrativeGender(document, errors) {
  const gender = selectNode(
    "/hl7:ClinicalDocument/hl7:recordTarget/hl7:patientRole/hl7:patient/hl7:administrativeGenderCode",
    document,
  );
  if (!gender) {
    return;
  }

  const code = stringValue("@code", gender);
  const codeSystem = stringValue("@codeSystem", gender);

  if (codeSystem !== CODE_SYSTEMS.administrativeGender) {
    errors.push(
      makeError(
        "patient.gender.codeSystem",
        `administrativeGenderCode must use codeSystem ${CODE_SYSTEMS.administrativeGender} but found ${codeSystem || "empty"}.`,
        "patient/administrativeGenderCode/@codeSystem",
        gender,
      ),
    );
  }

  if (!ALLOWED_VALUES.administrativeGenderCodes.has(code)) {
    errors.push(
      makeError(
        "patient.gender.code",
        `administrativeGenderCode/@code must be one of ${Array.from(ALLOWED_VALUES.administrativeGenderCodes).join(", ")} but found ${code || "empty"}.`,
        "patient/administrativeGenderCode/@code",
        gender,
      ),
    );
  }
}

function validateRaceAndEthnicity(document, errors) {
  const raceCode = selectNode(
    "/hl7:ClinicalDocument/hl7:recordTarget/hl7:patientRole/hl7:patient/hl7:raceCode",
    document,
  );
  if (raceCode) {
    const code = stringValue("@code", raceCode);
    const codeSystem = stringValue("@codeSystem", raceCode);

    if (codeSystem !== CODE_SYSTEMS.raceEthnicity) {
      errors.push(
        makeError(
          "patient.race.codeSystem",
          `raceCode must use codeSystem ${CODE_SYSTEMS.raceEthnicity} but found ${codeSystem || "empty"}.`,
          "patient/raceCode/@codeSystem",
          raceCode,
        ),
      );
    }

    if (!isLikelyRaceCode(code)) {
      errors.push(
        makeError(
          "patient.race.code",
          `raceCode/@code must look like a CDC race code but found ${code || "empty"}.`,
          "patient/raceCode/@code",
          raceCode,
        ),
      );
    }
  }

  const ethnicityCode = selectNode(
    "/hl7:ClinicalDocument/hl7:recordTarget/hl7:patientRole/hl7:patient/hl7:ethnicGroupCode",
    document,
  );
  if (!ethnicityCode) {
    return;
  }

  const code = stringValue("@code", ethnicityCode);
  const codeSystem = stringValue("@codeSystem", ethnicityCode);

  if (codeSystem !== CODE_SYSTEMS.raceEthnicity) {
    errors.push(
      makeError(
        "patient.ethnicity.codeSystem",
        `ethnicGroupCode must use codeSystem ${CODE_SYSTEMS.raceEthnicity} but found ${codeSystem || "empty"}.`,
        "patient/ethnicGroupCode/@codeSystem",
        ethnicityCode,
      ),
    );
  }

  if (!ALLOWED_VALUES.ethnicityCodes.has(code)) {
    errors.push(
      makeError(
        "patient.ethnicity.code",
        `ethnicGroupCode/@code must be one of ${Array.from(ALLOWED_VALUES.ethnicityCodes).join(", ")} but found ${code || "empty"}.`,
        "patient/ethnicGroupCode/@code",
        ethnicityCode,
      ),
    );
  }
}

function validatePreferredLanguage(document, errors) {
  const languageNodes = selectNodes(
    "/hl7:ClinicalDocument/hl7:recordTarget/hl7:patientRole/hl7:patient/hl7:languageCommunication/hl7:languageCode",
    document,
  );

  for (const languageNode of languageNodes) {
    const code = stringValue("@code", languageNode);
    const codeSystem = stringValue("@codeSystem", languageNode);

    if (!isValidPreferredLanguage(code)) {
      errors.push(
        makeError(
          "patient.language.code",
          `Preferred language code must look like en or en-US but found ${code || "empty"}.`,
          "patient/languageCommunication/languageCode/@code",
          languageNode,
        ),
      );
    }

    if (codeSystem) {
      errors.push(
        makeError(
          "patient.language.codeSystem",
          `Preferred language languageCode must not declare codeSystem, but found ${codeSystem}.`,
          "patient/languageCommunication/languageCode/@codeSystem",
          languageNode,
        ),
      );
    }
  }
}

function validateSections(document, errors) {
  for (const sectionRule of SECTION_RULES) {
    const sections = getCandidateSections(document, sectionRule);

    for (const section of sections) {
      if (!hasTemplateRoot(section, sectionRule.requiredTemplateRoot)) {
        errors.push(
          makeError(
            `${sectionRule.id}.template`,
            `${sectionRule.label} must include templateId root ${sectionRule.requiredTemplateRoot}.`,
            `${sectionRule.label}/templateId`,
            section,
          ),
        );
      }

      const codeNode = selectNode("hl7:code", section);
      if (!codeNode) {
        errors.push(
          makeError(
            `${sectionRule.id}.code.missing`,
            `${sectionRule.label} is missing its section code element.`,
            `${sectionRule.label}/code`,
            section,
          ),
        );
        continue;
      }

      const code = stringValue("@code", codeNode);
      const codeSystem = stringValue("@codeSystem", codeNode);

      if (codeSystem !== sectionRule.expectedCodeSystem) {
        errors.push(
          makeError(
            `${sectionRule.id}.codeSystem`,
            `${sectionRule.label} must use codeSystem ${sectionRule.expectedCodeSystem} but found ${codeSystem || "empty"}.`,
            `${sectionRule.label}/code/@codeSystem`,
            codeNode,
          ),
        );
      }

      if (code !== sectionRule.expectedCode) {
        errors.push(
          makeError(
            `${sectionRule.id}.code`,
            `${sectionRule.label} must use code ${sectionRule.expectedCode} but found ${code || "empty"}.`,
            `${sectionRule.label}/code/@code`,
            codeNode,
          ),
        );
      }
    }
  }
}

function validateAllergyEntries(document, errors) {
  const allergySections = getCandidateSections(document, SECTION_RULES[0]);

  for (const section of allergySections) {
    const acts = selectNodes("./hl7:entry/hl7:act", section);

    for (const act of acts) {
      if (!hasTemplateRoot(act, TEMPLATE_ROOTS.allergyConcernAct)) {
        errors.push(
          makeError(
            "allergy.concern.template",
            `Allergy concern act must include templateId root ${TEMPLATE_ROOTS.allergyConcernAct}.`,
            "allergy/act/templateId",
            act,
          ),
        );
      }

      const codeNode = selectNode("./hl7:code", act);
      if (codeNode) {
        const code = stringValue("@code", codeNode);
        const codeSystem = stringValue("@codeSystem", codeNode);
        const isKnownAllergyConcernCode =
          (code === "48765-2" && codeSystem === CODE_SYSTEMS.loinc) ||
          (code === "CONC" && codeSystem === CODE_SYSTEMS.actClass);

        if (!isKnownAllergyConcernCode) {
          errors.push(
            makeError(
              "allergy.concern.codeSystem",
              `Allergy concern act code must use either 48765-2/${CODE_SYSTEMS.loinc} or CONC/${CODE_SYSTEMS.actClass}, but found ${code || "empty"}/${codeSystem || "empty"}.`,
              "allergy/act/code/@codeSystem",
              codeNode,
            ),
          );
        }
      }

      const observation = selectNode("./hl7:entryRelationship/hl7:observation", act);
      if (!observation) {
        continue;
      }

      if (!hasTemplateRoot(observation, TEMPLATE_ROOTS.allergyObservation)) {
        errors.push(
          makeError(
            "allergy.observation.template",
            `Allergy observation must include templateId root ${TEMPLATE_ROOTS.allergyObservation}.`,
            "allergy/observation/templateId",
            observation,
          ),
        );
      }

      const valueNode = selectNode("./hl7:value", observation);
      if (!valueNode) {
        continue;
      }

      const valueCode = stringValue("@code", valueNode);
      const valueCodeSystem = stringValue("@codeSystem", valueNode);

      if (valueCodeSystem !== CODE_SYSTEMS.snomed) {
        errors.push(
          makeError(
            "allergy.observation.value.codeSystem",
            `Allergy observation value must use SNOMED codeSystem ${CODE_SYSTEMS.snomed} but found ${valueCodeSystem || "empty"}.`,
            "allergy/observation/value/@codeSystem",
            valueNode,
          ),
        );
      }

      if (valueCode !== "419511003") {
        errors.push(
          makeError(
            "allergy.observation.value.code",
            `Allergy observation value code must be 419511003 but found ${valueCode || "empty"}.`,
            "allergy/observation/value/@code",
            valueNode,
          ),
        );
      }
    }
  }
}

function validateMedicationEntries(document, errors) {
  const medicationSections = getCandidateSections(document, SECTION_RULES[1]);

  for (const section of medicationSections) {
    const activities = selectNodes("./hl7:entry/hl7:substanceAdministration", section);

    for (const activity of activities) {
      if (!hasTemplateRoot(activity, TEMPLATE_ROOTS.medicationActivity)) {
        errors.push(
          makeError(
            "medication.activity.template",
            `Medication activity must include templateId root ${TEMPLATE_ROOTS.medicationActivity}.`,
            "medication/activity/templateId",
            activity,
          ),
        );
      }

      const routeCode = selectNode("./hl7:routeCode", activity);
      if (routeCode) {
        const code = stringValue("@code", routeCode);
        const codeSystem = stringValue("@codeSystem", routeCode);

        if (codeSystem !== CODE_SYSTEMS.nci) {
          errors.push(
            makeError(
              "medication.route.codeSystem",
              `Medication routeCode must use codeSystem ${CODE_SYSTEMS.nci} but found ${codeSystem || "empty"}.`,
              "medication/activity/routeCode/@codeSystem",
              routeCode,
            ),
          );
        }

        if (!ALLOWED_VALUES.routeCodes.has(code)) {
          errors.push(
            makeError(
              "medication.route.code",
              `Medication routeCode must be one of ${Array.from(ALLOWED_VALUES.routeCodes).join(", ")} but found ${code || "empty"}.`,
              "medication/activity/routeCode/@code",
              routeCode,
            ),
          );
        }
      }

      const manufacturedProducts = selectNodes(
        ".//hl7:manufacturedProduct[hl7:manufacturedMaterial/hl7:code]",
        activity,
      );

      for (const product of manufacturedProducts) {
        if (!hasTemplateRoot(product, TEMPLATE_ROOTS.medicationInformation)) {
          errors.push(
            makeError(
              "medication.information.template",
              `Medication manufacturedProduct must include templateId root ${TEMPLATE_ROOTS.medicationInformation}.`,
              "medication/manufacturedProduct/templateId",
              product,
            ),
          );
        }

        const codeNode = selectNode("./hl7:manufacturedMaterial/hl7:code", product);
        if (!codeNode) {
          continue;
        }

        const code = stringValue("@code", codeNode);
        const codeSystem = stringValue("@codeSystem", codeNode);

        if (codeSystem !== CODE_SYSTEMS.rxnorm) {
          errors.push(
            makeError(
              "medication.information.codeSystem",
              `Medication manufacturedMaterial code must use RxNorm codeSystem ${CODE_SYSTEMS.rxnorm} but found ${codeSystem || "empty"}.`,
              "medication/manufacturedMaterial/code/@codeSystem",
              codeNode,
            ),
          );
        }

        if (!/^\d+$/.test(code)) {
          errors.push(
            makeError(
              "medication.information.code",
              `Medication manufacturedMaterial code must be a numeric RxNorm identifier but found ${code || "empty"}.`,
              "medication/manufacturedMaterial/code/@code",
              codeNode,
            ),
          );
        }
      }
    }
  }
}

function validateProblemEntries(document, errors) {
  const problemSections = getCandidateSections(document, SECTION_RULES[2]);

  for (const section of problemSections) {
    const acts = selectNodes("./hl7:entry/hl7:act", section);

    for (const act of acts) {
      if (!hasTemplateRoot(act, TEMPLATE_ROOTS.problemConcernAct)) {
        errors.push(
          makeError(
            "problem.concern.template",
            `Problem concern act must include templateId root ${TEMPLATE_ROOTS.problemConcernAct}.`,
            "problem/act/templateId",
            act,
          ),
        );
      }

      const actCode = selectNode("./hl7:code", act);
      if (actCode) {
        const code = stringValue("@code", actCode);
        const codeSystem = stringValue("@codeSystem", actCode);

        if (codeSystem !== CODE_SYSTEMS.actClass) {
          errors.push(
            makeError(
              "problem.concern.codeSystem",
              `Problem concern act code must use codeSystem ${CODE_SYSTEMS.actClass} but found ${codeSystem || "empty"}.`,
              "problem/act/code/@codeSystem",
              actCode,
            ),
          );
        }

        if (code !== "CONC") {
          errors.push(
            makeError(
              "problem.concern.code",
              `Problem concern act code must be CONC but found ${code || "empty"}.`,
              "problem/act/code/@code",
              actCode,
            ),
          );
        }
      }

      const observation = selectNode("./hl7:entryRelationship/hl7:observation", act);
      if (!observation) {
        continue;
      }

      if (!hasTemplateRoot(observation, TEMPLATE_ROOTS.problemObservation)) {
        errors.push(
          makeError(
            "problem.observation.template",
            `Problem observation must include templateId root ${TEMPLATE_ROOTS.problemObservation}.`,
            "problem/observation/templateId",
            observation,
          ),
        );
      }

      const codeNode = selectNode("./hl7:code", observation);
      if (!codeNode) {
        continue;
      }

      const code = stringValue("@code", codeNode);
      const codeSystem = stringValue("@codeSystem", codeNode);

      if (codeSystem !== CODE_SYSTEMS.snomed) {
        errors.push(
          makeError(
            "problem.observation.codeSystem",
            `Problem observation code must use SNOMED codeSystem ${CODE_SYSTEMS.snomed} but found ${codeSystem || "empty"}.`,
            "problem/observation/code/@codeSystem",
            codeNode,
          ),
        );
      }

      if (!ALLOWED_VALUES.problemObservationCodes.has(code)) {
        errors.push(
          makeError(
            "problem.observation.code",
            `Problem observation code must be one of ${Array.from(ALLOWED_VALUES.problemObservationCodes).join(", ")} but found ${code || "empty"}.`,
            "problem/observation/code/@code",
            codeNode,
          ),
        );
      }
    }
  }
}

function validateTemplateIdFormats(document, errors) {
  const templateIds = selectNodes("//hl7:templateId", document);
  for (const templateId of templateIds) {
    const root = stringValue("@root", templateId);
    if (root && !isValidOid(root)) {
      errors.push(
        makeError(
          "templateId.root.format",
          `templateId/@root must be an OID but found ${root}.`,
          "templateId/@root",
          templateId,
        ),
      );
    }
  }
}

function validateRules({ document }) {
  const errors = [];

  validateTypeId(document, errors);
  validateDocumentCode(document, errors);
  validateDocumentEffectiveTime(document, errors);
  validateConfidentialityCode(document, errors);
  validateDocumentLanguage(document, errors);
  validatePatientNames(document, errors);
  validateAdministrativeGender(document, errors);
  validateRaceAndEthnicity(document, errors);
  validatePreferredLanguage(document, errors);
  validateTemplateIdFormats(document, errors);
  validateSections(document, errors);
  validateAllergyEntries(document, errors);
  validateMedicationEntries(document, errors);
  validateProblemEntries(document, errors);

  return errors;
}

module.exports = {
  validateRules,
};
