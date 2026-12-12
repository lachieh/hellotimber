import "@tanstack/react-start";
import { createFileRoute } from "@tanstack/react-router";
import { postSms } from "../../features/phone/sms-handler";

export const Route = createFileRoute("/api/sms")({
  server: { handlers: { POST: postSms } },
});
