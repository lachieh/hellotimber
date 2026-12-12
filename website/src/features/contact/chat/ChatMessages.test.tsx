// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { ChatMessages, UnreadReply } from "./ChatMessages";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

it("checks for an existing chat only on Chat when the browser lost the read cursor", async () => {
  const fetcher = vi.fn<typeof fetch>(async () =>
    Response.json({
      messages: [{ id: 7, sender: "visitor", text: "Bo: Still there?", createdAt: Date.now() }],
    }),
  );
  vi.stubGlobal("fetch", fetcher);
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
  render(<UnreadReply />);
  expect(fetcher).not.toHaveBeenCalled();
  fetcher.mockRejectedValueOnce(new Error("offline"));
  const first = render(<ChatMessages />);
  await act(async () => {
    await fetcher.mock.results[0]?.value.catch(() => {});
  });
  expect(screen.queryByRole("status")).toBeNull();
  first.unmount();
  render(<ChatMessages />);
  expect(await screen.findByText("Still there?")).toBeDefined();
  expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ credentials: "include" });
});
