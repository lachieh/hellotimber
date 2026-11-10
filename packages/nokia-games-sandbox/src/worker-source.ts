import { SES_SOURCE } from "./generated/ses-source";
import { WORKER_RUNTIME } from "./generated/worker-runtime";

/**
 * The script of a game worker (plan 28 D7, D17): the SES shim, the bundled runtime, and a
 * bootstrap that waits for the `{ port }` the sandbox document sends and serves one game session
 * on that port. The shim is only ever evaluated here, never in the page that runs the phone.
 */
export const GAME_WORKER_SOURCE: string = `${SES_SOURCE}
${WORKER_RUNTIME}
addEventListener("message", function (event) {
  if (event.data && event.data.port) NokiaGameWorker.startGameWorker(event.data.port);
});
`;
