import ts from "typescript";
import { tracked, sourceProblem } from "./tracked.mjs";
import { restrictedPath } from "./review-rules.mjs";

const roots = [];
for (const file of tracked) {
  if (!/\.tsx?$/.test(file) || restrictedPath(file)) continue;
  const problem = sourceProblem(file);
  if (problem) {
    console.error(JSON.stringify(file), problem);
    process.exitCode = 1;
  } else roots.push(file);
}
const program = ts.createProgram(roots, {
  noEmit: true,
  strict: true,
  allowJs: true,
  skipLibCheck: true,
  allowImportingTsExtensions: true,
  verbatimModuleSyntax: true,
  erasableSyntaxOnly: true,
  target: ts.ScriptTarget.ES2023,
  jsx: ts.JsxEmit.ReactJSX,
  module: ts.ModuleKind.NodeNext,
});
const diagnostics = ts.getPreEmitDiagnostics(program);
if (diagnostics.length) {
  console.error(
    ts.formatDiagnostics(
      diagnostics,
      ts.createCompilerHost(program.getCompilerOptions()),
    ),
  );
  process.exitCode = 1;
}
console.log("TypeScript roots checked:", roots.length);
