import { describe, expect, it, vi } from "vite-plus/test";
import { pageHead, personJsonLd } from "./site";
import { SITEMAP_PATHS } from "./sitemap-paths";
import { POSTS } from "../writing/posts";

vi.mock("virtual:local-game-packages", () => ({ default: [] }));

describe("seo", () => {
  it("builds a titled head with description meta", () => {
    const head = pageHead({ section: "Phone book", description: "Get in touch." });
    expect(head.meta?.find((m) => m && "title" in m)).toEqual({
      title: "heywood.dev — Phone book",
    });
    expect(head.meta?.find((m) => m?.name === "description")).toEqual({
      name: "description",
      content: "Get in touch.",
    });
  });
  it("home head omits the dash suffix", () => {
    expect(pageHead({ description: "Portfolio." }).meta?.find((m) => m && "title" in m)).toEqual({
      title: "heywood.dev",
    });
  });
  it("lists the homepage, its sections in menu order and the posts, and nothing else (D15)", () => {
    expect(SITEMAP_PATHS).toEqual([
      "/",
      "/about",
      "/writing",
      "/experiments",
      "/contact",
      "/contact/chat",
      "/games",
      "/games/snake",
      "/games/2048",
      ...POSTS.map((post) => `/writing/${post.slug}`),
    ]);
  });
  it("Person JSON-LD has the expected shape", () => {
    const ld = JSON.parse(personJsonLd().children);
    expect(ld["@type"]).toBe("Person");
    expect(ld.name).toBe("Lachlan Heywood");
  });
});
