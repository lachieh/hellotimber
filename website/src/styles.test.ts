// The styling rules a compiler doesn't enforce (README "Styling: StyleX").
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vite-plus/test";

const SRC = fileURLToPath(new URL(".", import.meta.url));

const files = readdirSync(SRC, { recursive: true, encoding: "utf8" });
const sources = files
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
  .map((file) => ({ file, text: readFileSync(`${SRC}/${file}`, "utf8") }));

/** StyleX 0.19 compiles these to nothing and says nothing. */
const DROPPED =
  /^\s*(border|border(Top|Right|Bottom|Left|Block|Inline)|border(Block|Inline)(Start|End)|background|animation|all):/;

/**
 * Weighted namespaces applied conditionally for what an element is, never for what state it's in:
 * the weight never changes on an element once it's drawn.
 */
const WEIGHT_VARIANTS = new Set([
  "components/Callout.tsx#gist", // the TL;DR callout's body, chosen by its kind
  "components/Prose.tsx#headCell", // a table's header cells
  "features/writing/PostHeading.tsx#h2", // a heading's level
  "features/writing/PostHeading.tsx#h3",
]);

/** Whether `node` is the value an object literal gives `name` (`fontWeight: …`). */
function isProperty(node: ts.Node, name: string): node is ts.PropertyAssignment {
  return ts.isPropertyAssignment(node) && node.name.getText() === name;
}

/**
 * Where a font weight changes with state, which reflows the text: a weight under a pseudo-class
 * (`fontWeight: { default: 400, ":hover": 600 }`), or a namespace with a weight applied only when
 * a condition holds (`current && styles.current`). Media queries may change it: no state does.
 */
function weightsThatChangeWithState(file: string, text: string): string[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const weighted = new Set<string>();
  const found: string[] = [];
  const at = (node: ts.Node) =>
    `${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;

  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      node.expression.getText() === "stylex.create" &&
      node.arguments[0] !== undefined &&
      ts.isObjectLiteralExpression(node.arguments[0])
    ) {
      for (const namespace of node.arguments[0].properties) {
        if (!ts.isPropertyAssignment(namespace)) continue;
        const body = namespace.initializer;
        const weight = ts.isObjectLiteralExpression(body)
          ? body.properties.find((property) => isProperty(property, "fontWeight"))
          : undefined;
        if (weight === undefined) continue;
        weighted.add(namespace.name.getText());
        if (
          ts.isObjectLiteralExpression(weight.initializer) &&
          weight.initializer.properties.some(
            (condition) =>
              ts.isPropertyAssignment(condition) &&
              !/^["']?(default|@)/.test(condition.name.getText()),
          )
        )
          found.push(`${at(weight)} fontWeight changes under a pseudo-class`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);

  const applied = (node: ts.Node): void => {
    const conditional =
      (ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && [node.right]) ||
      (ts.isConditionalExpression(node) && [node.whenTrue, node.whenFalse]) ||
      [];
    for (const branch of conditional)
      if (
        ts.isPropertyAccessExpression(branch) &&
        branch.expression.getText() === "styles" &&
        weighted.has(branch.name.text) &&
        !WEIGHT_VARIANTS.has(`${file}#${branch.name.text}`)
      )
        found.push(`${at(branch)} styles.${branch.name.text} sets fontWeight only in some states`);
    ts.forEachChild(node, applied);
  };
  applied(source);
  return found;
}

describe("styles", () => {
  it("never change a font weight with state, which moves the text", () => {
    const found = sources
      .filter(({ text }) => text.includes("stylex.create("))
      .flatMap(({ file, text }) => weightsThatChangeWithState(file, text));
    expect(found).toEqual([]);
  });

  it("never use a shorthand StyleX silently drops", () => {
    const found = sources
      .filter(({ text }) => text.includes("stylex.create("))
      .flatMap(({ file, text }) =>
        text
          .split("\n")
          .map((line, index) => ({ line, at: `${file}:${index + 1}` }))
          .filter(({ line }) => DROPPED.test(line))
          .map(({ line, at }) => `${at} ${line.trim()}`),
      );
    expect(found).toEqual([]);
  });
});
