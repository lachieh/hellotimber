import "@tanstack/react-start/server-only";
import data from "./snapshot.json";
import { isContributionHistory, type ContributionHistory } from "./data.ts";

if (!isContributionHistory(data)) throw new Error("Invalid GitHub contribution snapshot");
const snapshot: ContributionHistory = data;
export default snapshot;
