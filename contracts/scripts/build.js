// Compiles src/ReceiptRoots.sol with solc 0.8.24 (npm), writes out/ReceiptRoots.json (abi + bytecode)
// and flat/ReceiptRoots.flat.sol (single file for Remix / explorer verification).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const solc = require("solc");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SETTINGS = { optimizer: { enabled: true, runs: 200 }, evmVersion: "cancun" };

function findImport(p) {
  for (const base of [path.join(root, "node_modules"), root]) {
    const f = path.join(base, p);
    if (fs.existsSync(f)) return { contents: fs.readFileSync(f, "utf8") };
  }
  return { error: "not found: " + p };
}
const input = {
  language: "Solidity",
  sources: { "src/ReceiptRoots.sol": { content: fs.readFileSync(path.join(root, "src/ReceiptRoots.sol"), "utf8") } },
  settings: { ...SETTINGS, outputSelection: { "*": { "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object"] } } },
};
const out = JSON.parse(solc.compile(JSON.stringify(input), { import: findImport }));
const errs = (out.errors || []).filter((e) => e.severity === "error");
if (errs.length) { console.error(errs.map((e) => e.formattedMessage).join("\n")); process.exit(1); }
const c = out.contracts["src/ReceiptRoots.sol"].ReceiptRoots;
fs.mkdirSync(path.join(root, "out"), { recursive: true });
fs.writeFileSync(path.join(root, "out/ReceiptRoots.json"), JSON.stringify({
  contractName: "ReceiptRoots", compiler: solc.version(), settings: SETTINGS,
  abi: c.abi, bytecode: "0x" + c.evm.bytecode.object, deployedBytecode: "0x" + c.evm.deployedBytecode.object,
}, null, 2));
fs.writeFileSync(path.join(root, "out/ReceiptRoots.abi.json"), JSON.stringify(c.abi, null, 2));

// flatten: inline imports once, keep one SPDX and one pragma
const seen = new Set();
function inline(file, src) {
  return src.replace(/^import\s+\{[^}]*\}\s+from\s+"([^"]+)";\s*$/gm, (_, imp) => {
    const resolved = imp.startsWith(".") ? path.join(path.dirname(file), imp) : imp;
    if (seen.has(resolved)) return "";
    seen.add(resolved);
    const body = findImport(resolved).contents;
    return `// ---- ${resolved} ----\n` + inline(resolved, body).replace(/^\/\/ SPDX-License-Identifier:.*$/m, "").replace(/^pragma solidity.*$/m, "");
  });
}
const main = fs.readFileSync(path.join(root, "src/ReceiptRoots.sol"), "utf8");
const flat = inline("src/ReceiptRoots.sol", main);
fs.mkdirSync(path.join(root, "flat"), { recursive: true });
fs.writeFileSync(path.join(root, "flat/ReceiptRoots.flat.sol"), flat);
// the flat file must compile on its own
const flatOut = JSON.parse(solc.compile(JSON.stringify({ language: "Solidity", sources: { "ReceiptRoots.flat.sol": { content: flat } }, settings: { ...SETTINGS, outputSelection: { "*": { "*": ["evm.deployedBytecode.object"] } } } })));
const flatErr = (flatOut.errors || []).filter((e) => e.severity === "error");
if (flatErr.length) { console.error("flat:", flatErr.map((e) => e.formattedMessage).join("\n")); process.exit(1); }
const same = flatOut.contracts["ReceiptRoots.flat.sol"].ReceiptRoots.evm.deployedBytecode.object.slice(0, -106) === c.evm.deployedBytecode.object.slice(0, -106);
console.log("compiled", solc.version(), "bytecode bytes", c.evm.bytecode.object.length / 2, "| flat compiles:", true, "| same runtime code (ignoring metadata):", same);
