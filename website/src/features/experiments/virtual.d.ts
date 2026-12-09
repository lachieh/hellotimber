declare module "virtual:experiments" {
  const registry: ReturnType<typeof import("./registry").registerExperiments>;
  export default registry;
}
