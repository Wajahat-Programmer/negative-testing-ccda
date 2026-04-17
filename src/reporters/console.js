const path = require("node:path");

function relativePath(filePath) {
  return path.relative(process.cwd(), filePath) || filePath;
}

function printFileResult(result) {
  const prefix = result.status === "pass" ? "PASS" : "FAIL";
  console.log(`${prefix} ${relativePath(result.filePath)}`);

  for (const error of result.errors) {
    const location = error.location ? ` (${error.location})` : "";
    console.log(`  - [${error.category}] ${error.ruleId}${location}: ${error.message}`);
  }
}

function printBatchReport(batchResult) {
  console.log(`Scanned ${batchResult.totalFiles} XML file(s) in ${relativePath(batchResult.targetPath)}.`);
  console.log(`Passed: ${batchResult.passed}`);
  console.log(`Failed: ${batchResult.failed}`);
  console.log("");

  for (const result of batchResult.results) {
    printFileResult(result);
  }
}

module.exports = {
  printBatchReport,
  printFileResult,
};
