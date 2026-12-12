export function staticPages(experiments: string[]) {
  const paths = new Set(["/", "/sitemap.xml", "/rss.xml", ...experiments]);
  return {
    pages: [...paths].map((path) => ({ path })),
    prerender: {
      enabled: true,
      autoStaticPathsDiscovery: false,
      autoSubfolderIndex: false,
      crawlLinks: true,
      failOnError: true,
      filter({ path }: { path: string }) {
        return paths.has(path) || /^\/(?!api\/)[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(path);
      },
    },
  };
}
