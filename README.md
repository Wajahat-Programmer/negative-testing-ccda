# Pure Node.js CCDA Validator

This project validates the CCDA negative-testing XML documents in:

- `NegativeTesting_USCDI`
- `NegativeTesting_CarePlan`

It is intentionally corpus-driven. Instead of trying to clone the full ONC Java validator, it implements the focused set of checks that appear in the XML fixtures already present in this repository.

## Install

```bash
npm install
```

## Usage

Validate a single file:

```bash
npm run validate:file -- --file "NegativeTesting_USCDI/NT_Bad_DocCode_r11_v2.xml"
```

Validate one folder:

```bash
npm run validate:batch -- --dir "NegativeTesting_USCDI"
```

Validate the whole repository:

```bash
npm run validate
```

## What it checks

The validator currently covers the negative-testing categories that are visible in the repository:

- malformed XML and invalid root structure
- invalid `ClinicalDocument` `typeId`
- invalid document `code`
- invalid document `effectiveTime`
- invalid confidentiality and language codes
- missing or empty patient name parts
- invalid administrative gender values
- invalid race and ethnicity values
- invalid preferred language declarations
- missing or incorrect template IDs for the allergy, medication, and problem sections
- missing or incorrect template IDs for key entry templates under those sections
- targeted bad code and bad codeSystem checks for:
  - allergy concern acts
  - allergy observations
  - medication activities
  - medication information entries
  - problem concern acts
  - problem observations

## Reporting

Each validation error is normalized into a consistent structure with:

- `category`
- `ruleId`
- `message`
- `location`
- `snippet`

Batch mode prints a summary plus per-file grouped failures.

## Scope notes

This validator is optimized for the negative-testing corpus in this repository. It does not attempt full feature parity with the ONC reference validator, its vocabulary services, or its scenario validation stack.
