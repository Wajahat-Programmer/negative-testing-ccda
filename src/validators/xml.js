const fs = require("node:fs/promises");
const path = require("node:path");
const { DOMParser } = require("@xmldom/xmldom");

function normalizeMessage(level, message) {
  return `${level}: ${String(message).trim()}`.replace(/\s+/g, " ");
}

async function parseXmlFile(filePath) {
  const absolutePath = path.resolve(filePath);
  const xml = await fs.readFile(absolutePath, "utf8");
  const parseMessages = [];

  const parser = new DOMParser({
    locator: {},
    errorHandler: {
      warning: (message) => {
        parseMessages.push(normalizeMessage("warning", message));
      },
      error: (message) => {
        parseMessages.push(normalizeMessage("error", message));
      },
      fatalError: (message) => {
        parseMessages.push(normalizeMessage("fatal", message));
      },
    },
  });

  const document = parser.parseFromString(xml, "text/xml");
  const rootNode = document?.documentElement || null;

  const errors = parseMessages.map((message) => ({
    category: "xml",
    ruleId: "xml.parse",
    message,
  }));

  if (!rootNode) {
    errors.push({
      category: "xml",
      ruleId: "xml.root",
      message: "XML document does not contain a root element.",
    });
  } else if (rootNode.localName !== "ClinicalDocument") {
    errors.push({
      category: "xml",
      ruleId: "xml.root",
      message: `Expected root element ClinicalDocument but found ${rootNode.localName}.`,
    });
  }

  return {
    document,
    errors,
    rootName: rootNode?.localName || null,
    xml,
  };
}

module.exports = {
  parseXmlFile,
};
