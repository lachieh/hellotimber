import type { ExperimentDefinition } from "@heywood.dev/experiments";

type RegisteredExperiment = ExperimentDefinition<readonly string[]>;

export function registerExperiments(entries: readonly (readonly [string, RegisteredExperiment])[]) {
  const registry = new Map<string, RegisteredExperiment>();
  const packageNames = new Map<string, string>();
  for (const [name, experiment] of entries) {
    const slug = experiment.slug ?? name.replace(/^@heywood\.dev\/experiment-/, "");
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new Error(`Invalid experiment slug "${slug}" in ${name}`);
    }
    const previous = packageNames.get(slug);
    if (previous) throw new Error(`Duplicate experiment slug "${slug}" in ${previous} and ${name}`);
    registry.set(slug, experiment);
    packageNames.set(slug, name);
  }
  return registry;
}
