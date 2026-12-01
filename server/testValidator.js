import { validateSyntax, validateAndFixCode } from './services/codeValidator.js';
import { validateAndRepairRevisedFiles } from './services/ai.js';
import { applyOperations, hashContent } from './services/diff.js';
import assert from 'assert';

console.log("Running validator & syntax tests...");

// 1. Valid JavaScript
const validJS = `import React from 'react';\nexport default function App() {\n  return <div>Hello World</div>;\n}\n`;
const res1 = validateSyntax(validJS, "/App.js");
assert.strictEqual(res1.valid, true, "Valid JS should pass");

// 2. CSS files should be skipped
const cssCode = `body { background: #fff; }\n`;
const res2 = validateSyntax(cssCode, "/styles.css");
assert.strictEqual(res2.valid, true, "CSS files should be skipped and return valid");

// 3. Invalid syntax (missing closing brace / unclosed parenthesis)
const invalidJS = `import React from 'react';\nexport default function App() {\n  return <div>Hello World;\n}\n`;
const res3 = validateSyntax(invalidJS, "/App.js");
assert.strictEqual(res3.valid, false, "Invalid JS with syntax error should fail");
assert.ok(res3.error, "Should include error message");

// 4. Test hashContent output format
const testHash = hashContent("test content");
assert.strictEqual(typeof testHash, "string");
assert.strictEqual(testHash.length, 12, "Hash should be 12 chars long");

// 5. Test validateAndRepairRevisedFiles with valid files and path variants (with/without leading slash)
async function runAsyncTests() {
    const initialFiles = {
        "/App.js": { content: validJS, hash: hashContent(validJS) },
        "components/Header.jsx": { content: validJS, hash: hashContent(validJS) }
    };

    const operations = [
        { op: "create", path: "/NewComp.jsx", content: validJS },
        { op: "update", path: "components/Header.jsx", search: "Hello World", replace: "Header World" }
    ];

    const { files: rawUpdatedFiles } = applyOperations(initialFiles, operations);

    const updatedFiles = await validateAndRepairRevisedFiles(rawUpdatedFiles, operations, "Add component and update header");

    assert.ok(updatedFiles["/NewComp.jsx"], "NewComp should exist");
    assert.ok(updatedFiles["components/Header.jsx"], "Header should preserve path without leading slash");
    assert.strictEqual(updatedFiles["/NewComp.jsx"].hash.length, 12, "Hash should be correctly generated");

    console.log("All async revision validation & hash tests passed successfully!");
}

runAsyncTests().then(() => {
    console.log("All syntax validator tests passed successfully!");
}).catch((err) => {
    console.error("Test failed:", err);
    process.exit(1);
});
