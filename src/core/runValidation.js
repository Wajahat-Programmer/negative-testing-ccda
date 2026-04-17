const fs = require("node:fs/promises");
const path = require("node:path");
const { parseXmlFile } = require("../validators/xml");
const { validateRules } = require("../validators/rules");

async function discoverXmlFiles(targetPath) {
  const absolutePath = path.resolve(targetPath);
  const stats = await fs.stat(absolutePath);

  if (stats.isFile()) {
    return absolutePath.toLowerCase().endsWith(".xml") ? [absolutePath] : [];
  }

  const entries = await fs.readdir(absolutePath, { withFileTypes: true });
  const nestedResults = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(absolutePath, entry.name);
      if (entry.isDirectory()) {
        return discoverXmlFiles(entryPath);
      }

      return entry.name.toLowerCase().endsWith(".xml") ? [entryPath] : [];
    }),
  );

  return nestedResults.flat().sort((left, right) => left.localeCompare(right));
}

async function validateFile(filePath) {
  const parsed = await parseXmlFile(filePath);
  const errors = [...parsed.errors];

  if (errors.length === 0) {
    errors.push(...validateRules({ document: parsed.document, filePath }));
  }

  return {
    filePath: path.resolve(filePath),
    status: errors.length > 0 ? "fail" : "pass",
    errorCount: errors.length,
    errors,
  };
}

async function validateBatch(targetPath) {
  const files = await discoverXmlFiles(targetPath);
  const results = [];

  for (const filePath of files) {
    results.push(await validateFile(filePath));
  }

  const passed = results.filter((result) => result.status === "pass").length;
  const failed = results.length - passed;

  return {
    targetPath: path.resolve(targetPath),
    totalFiles: results.length,
    passed,
    failed,
    results,
  };
}

module.exports = {
  discoverXmlFiles,
  validateBatch,
  validateFile,
};
