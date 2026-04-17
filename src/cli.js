#!/usr/bin/env node

const { validateBatch, validateFile } = require("./core/runValidation");
const { printBatchReport, printFileResult } = require("./reporters/console");

function getFlagValue(args, flagName) {
  const index = args.indexOf(flagName);
  if (index === -1) {
    return null;
  }

  return args[index + 1] || null;
}

function printUsage() {
  console.log("Usage:");
  console.log("  npm run validate:file -- --file <path-to-xml>");
  console.log("  npm run validate:batch -- --dir <path-to-folder>");
}

async function main() {
  const [, , command, ...args] = process.argv;

  if (!command) {
    printUsage();
    process.exitCode = 1;
    return;
  }

  if (command === "validate:file") {
    const filePath = getFlagValue(args, "--file");
    if (!filePath) {
      console.error("Missing required --file argument.");
      printUsage();
      process.exitCode = 1;
      return;
    }

    const result = await validateFile(filePath);
    printFileResult(result);
    process.exitCode = result.status === "pass" ? 0 : 1;
    return;
  }

  if (command === "validate:batch") {
    const targetDirectory = getFlagValue(args, "--dir") || ".";
    const batchResult = await validateBatch(targetDirectory);
    printBatchReport(batchResult);
    process.exitCode = batchResult.failed === 0 ? 0 : 1;
    return;
  }

  console.error(`Unknown command: ${command}`);
  printUsage();
  process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
