import { createServerFn } from "@tanstack/react-start";
import { getContributionHistory } from "./server";

export const getContributions = createServerFn({ method: "GET" }).handler(() =>
  getContributionHistory(),
);
