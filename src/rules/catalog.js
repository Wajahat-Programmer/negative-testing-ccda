const TEMPLATE_ROOTS = {
  ccdDocument: "2.16.840.1.113883.10.20.22.1.2",
  carePlanDocument: "2.16.840.1.113883.10.20.22.1.15",
  allergySection: "2.16.840.1.113883.10.20.22.2.6.1",
  medicationSection: "2.16.840.1.113883.10.20.22.2.1.1",
  problemSection: "2.16.840.1.113883.10.20.22.2.5.1",
  allergyConcernAct: "2.16.840.1.113883.10.20.22.4.30",
  allergyObservation: "2.16.840.1.113883.10.20.22.4.7",
  medicationActivity: "2.16.840.1.113883.10.20.22.4.16",
  medicationInformation: "2.16.840.1.113883.10.20.22.4.23",
  problemConcernAct: "2.16.840.1.113883.10.20.22.4.3",
  problemObservation: "2.16.840.1.113883.10.20.22.4.4",
};

const CODE_SYSTEMS = {
  loinc: "2.16.840.1.113883.6.1",
  confidentiality: "2.16.840.1.113883.5.25",
  administrativeGender: "2.16.840.1.113883.5.1",
  raceEthnicity: "2.16.840.1.113883.6.238",
  actClass: "2.16.840.1.113883.5.6",
  actCode: "2.16.840.1.113883.5.4",
  snomed: "2.16.840.1.113883.6.96",
  rxnorm: "2.16.840.1.113883.6.88",
  nci: "2.16.840.1.113883.3.26.1.1",
};

const DOCUMENT_RULES = [
  {
    documentTemplateRoot: TEMPLATE_ROOTS.ccdDocument,
    expectedCode: "34133-9",
    expectedCodeSystem: CODE_SYSTEMS.loinc,
    label: "CCD",
  },
  {
    documentTemplateRoot: TEMPLATE_ROOTS.carePlanDocument,
    expectedCode: "52521-2",
    expectedCodeSystem: CODE_SYSTEMS.loinc,
    label: "Care Plan",
  },
];

const SECTION_RULES = [
  {
    id: "section.allergy",
    requiredTemplateRoot: TEMPLATE_ROOTS.allergySection,
    expectedCode: "48765-2",
    expectedCodeSystem: CODE_SYSTEMS.loinc,
    titlePattern: /^allerg/i,
    label: "Allergies section",
  },
  {
    id: "section.medication",
    requiredTemplateRoot: TEMPLATE_ROOTS.medicationSection,
    expectedCode: "10160-0",
    expectedCodeSystem: CODE_SYSTEMS.loinc,
    titlePattern: /^medications$/i,
    label: "Medications section",
  },
  {
    id: "section.problem",
    requiredTemplateRoot: TEMPLATE_ROOTS.problemSection,
    expectedCode: "11450-4",
    expectedCodeSystem: CODE_SYSTEMS.loinc,
    titlePattern: /^problems?$/i,
    label: "Problem section",
  },
];

const ALLOWED_VALUES = {
  confidentialityCodes: new Set(["L", "M", "N", "R", "U", "V"]),
  administrativeGenderCodes: new Set(["F", "M", "UN"]),
  ethnicityCodes: new Set(["2135-2", "2186-5"]),
  routeCodes: new Set(["C38216", "C38276", "C38288"]),
  problemObservationCodes: new Set(["29308", "409586006", "55607006", "64572001"]),
};

module.exports = {
  ALLOWED_VALUES,
  CODE_SYSTEMS,
  DOCUMENT_RULES,
  SECTION_RULES,
  TEMPLATE_ROOTS,
};
