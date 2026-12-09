import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vite-plus/test";
import { createEditorialReview } from "../src/editorial-review";
import { mdxInspector } from "../src/inspect-mdx";

// A site's frontmatter check, as small as these tests need: the block, with a real date.
const inspectEditorialMdx = mdxInspector({
  frontmatter(source, path) {
    const block = /^---\n([\s\S]*?)\n---\n/.exec(source)?.[1] ?? "";
    const date = /^date: (.*)$/m.exec(block)?.[1];
    if (date === undefined || Number.isNaN(Date.parse(date))) {
      throw new Error(`${path}: the date isn't a date.`);
    }
    return block;
  },
});

const header = "---\ntitle: Nokia\ndate: 2026-11-03\nsummary: A phone\n---\n\n";
const before = "A paragraph about a phone.";
const after = "A paragraph about the Nokia **3310**.";
const proposal = { id: "one", title: "Name the phone", reason: "Be specific", before, after };
const folders: string[] = [];

afterEach(async () => {
  await Promise.all(folders.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function fixture(body = before, proposals = [proposal], inspect = inspectEditorialMdx) {
  const dir = await mkdtemp(join(tmpdir(), "editorial-review-"));
  folders.push(dir);
  const paths = {
    source: join(dir, "post.mdx"),
    proposals: join(dir, "proposals.json"),
    decisions: join(dir, "decisions.json"),
  };
  await writeFile(paths.source, header + body);
  await writeFile(paths.proposals, JSON.stringify(proposals));
  return { paths, store: createEditorialReview(paths, inspect) };
}

async function first(store: ReturnType<typeof createEditorialReview>) {
  const [suggestion] = await store.list();
  if (suggestion === undefined) throw new Error("Expected a pending suggestion");
  return { id: suggestion.id, revision: suggestion.revision };
}

it("persists edits, approves and rejects independently, and retains unrelated source changes", async () => {
  const second = { ...proposal, id: "two", before: "Leave this.", after: "Remove this." };
  const { paths, store } = await fixture(before + "\n\n" + second.before, [proposal, second]);
  const original = await first(store);
  const replacement = "Read about the [Nokia](/experiments/nokia-emulator).";
  await store.decide({ ...original, action: "edit", replacement });
  expect(await readFile(paths.source, "utf8")).toBe(header + before + "\n\n" + second.before);

  const reloaded = createEditorialReview(paths, inspectEditorialMdx);
  expect(await reloaded.list()).toMatchObject([{ after: replacement }, { id: "two" }]);
  await expect(reloaded.decide({ ...original, action: "approve" })).rejects.toMatchObject({
    status: 409,
  });
  await writeFile(paths.source, header + before + "\n\n" + second.before + "\n\nNew text.");
  await reloaded.decide({ ...(await first(reloaded)), action: "approve" });
  await reloaded.decide({ ...(await first(reloaded)), action: "reject" });

  expect(await createEditorialReview(paths, inspectEditorialMdx).list()).toEqual([]);
  expect(await readFile(paths.source, "utf8")).toBe(
    header + replacement + "\n\n" + second.before + "\n\nNew text.",
  );
  expect(JSON.parse(await readFile(paths.proposals, "utf8"))).toEqual([proposal, second]);
});

it.each(["A different paragraph.", before + "\n\n" + before])(
  "keeps a saved replacement pending when source changes to %s",
  async (body) => {
    const { paths, store } = await fixture();
    await store.decide({ ...(await first(store)), action: "edit", replacement: "A better draft." });
    await writeFile(paths.source, header + body);
    const target = await first(store);
    await expect(store.decide({ ...target, action: "approve" })).rejects.toMatchObject({
      status: 409,
    });
    expect(await store.list()).toMatchObject([{ after: "A better draft." }]);
    await store.decide({ ...target, action: "reject" });
    expect(await readFile(paths.source, "utf8")).toBe(header + body);
  },
);

it("serializes overlapping approvals and supports deleting a unique snippet", async () => {
  const { paths, store } = await fixture(before, [
    { ...proposal, after: "" },
    { ...proposal, id: "two" },
  ]);
  const [one, two] = await store.list();
  if (one === undefined || two === undefined) throw new Error("Expected two suggestions");
  const results = await Promise.allSettled(
    [one, two].map(({ id, revision }) => store.decide({ id, revision, action: "approve" })),
  );
  expect(results.map(({ status }) => status)).toEqual(["fulfilled", "rejected"]);
  expect(await readFile(paths.source, "utf8")).toBe(header);
  expect(await store.list()).toMatchObject([{ id: "two" }]);
});

it("detects an independent source write during validation", async () => {
  let changeSource: (() => Promise<void>) | undefined;
  const { paths, store } = await fixture(before, [proposal], async (source, path) => {
    await changeSource?.();
    return inspectEditorialMdx(source, path);
  });
  changeSource = () => writeFile(paths.source, header + before + "\n\nA concurrent edit.");
  await expect(store.decide({ ...(await first(store)), action: "approve" })).rejects.toMatchObject({
    status: 409,
  });
  expect(await readFile(paths.source, "utf8")).toBe(header + before + "\n\nA concurrent edit.");
  expect(await store.list()).toMatchObject([{ id: proposal.id }]);
});

it.each([
  "{(() => 1)()}",
  '<Screenshot src="/foo" />',
  "<!-- raw HTML -->",
  "import x from 'x'\n\nText",
  "export const changed = 1",
  "[click](javascript&#x3a;alert(1))",
  "![image](data:image/svg+xml;base64,Jw)",
  "[ref]: javascript:alert%281%29\n\n[Use][ref]",
])("rejects browser executable syntax and unsafe destinations in %s", async (replacement) => {
  const { paths, store } = await fixture();
  await expect(
    store.decide({ ...(await first(store)), action: "edit", replacement }),
  ).rejects.toMatchObject({ status: 422 });
  expect(await store.list()).toMatchObject([{ after }]);
  expect(await readFile(paths.source, "utf8")).toBe(header + before);
});

it("allows trusted JSX and safe Markdown around it and checks the assembled MDX", async () => {
  const figure = "<Screenshot width={1440} />";
  const trusted = { ...proposal, after: after + "\n\n" + figure };
  const { paths, store } = await fixture("<TLDR>\n\n" + before + "\n\n</TLDR>", [trusted]);
  const replacement = "Revised prose with `{literal}`.\n\n" + figure;
  await store.decide({ ...(await first(store)), action: "edit", replacement });
  await expect(
    store.decide({
      ...(await first(store)),
      action: "edit",
      replacement: replacement.replace("1440", "100"),
    }),
  ).rejects.toMatchObject({ status: 422 });
  await store.decide({ ...(await first(store)), action: "approve" });
  expect(await readFile(paths.source, "utf8")).toBe(
    header + "<TLDR>\n\n" + replacement + "\n\n</TLDR>",
  );
});

it("lets the author edit the proposed title while leaving other frontmatter alone", async () => {
  const title = {
    ...proposal,
    before: "title: Nokia",
    after: 'title: "A Working Nokia"',
  };
  const { paths, store } = await fixture(before, [title]);
  const target = await first(store);
  await expect(
    store.decide({ ...target, action: "edit", replacement: 'title: "A Phone"\ndraft: true' }),
  ).rejects.toMatchObject({ status: 422 });
  const replacement = 'title: "Building a Nokia 3310"';
  await store.decide({ ...target, action: "edit", replacement });
  expect(await readFile(paths.source, "utf8")).toBe(header + before);
  await store.decide({ ...(await first(store)), action: "approve" });
  expect(await readFile(paths.source, "utf8")).toBe(
    header.replace(title.before, replacement) + before,
  );
});

it("verifies frontmatter and full MDX for server-seeded replacements", async () => {
  const invalid = [
    { ...proposal, before: "date: 2026-11-03", after: "date: invalid" },
    { ...proposal, id: "two", after: "<Unclosed>" },
  ];
  const { paths, store } = await fixture(before, invalid);
  for (const { id, revision } of await store.list()) {
    await expect(store.decide({ id, revision, action: "approve" })).rejects.toMatchObject({
      status: 422,
    });
  }
  expect(await readFile(paths.source, "utf8")).toBe(header + before);
});

it("rejects browser edits to dates even when the date is valid", async () => {
  const { paths, store } = await fixture(before, [
    { ...proposal, before: "date: 2026-11-03", after: "date: 2026-11-04" },
  ]);
  await expect(
    store.decide({
      ...(await first(store)),
      action: "edit",
      replacement: "date: 2026-11-05",
    }),
  ).rejects.toMatchObject({ status: 422 });
  await store.decide({ ...(await first(store)), action: "approve" });
  expect(await readFile(paths.source, "utf8")).toContain("date: 2026-11-04");
});

it("rejects new references to an existing unsafe Markdown destination", async () => {
  const { store } = await fixture(before + "\n\n[legacy]: javascript:alert%281%29");
  await expect(
    store.decide({
      ...(await first(store)),
      action: "edit",
      replacement: "Read the [legacy link][legacy].",
    }),
  ).rejects.toMatchObject({ status: 422 });
});
