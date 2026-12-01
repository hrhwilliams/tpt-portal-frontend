import { describe, expect, it } from "vitest";
import { load } from "./+layout";

const run = (res: Response) =>
  load({ fetch: (async () => res) as typeof globalThis.fetch } as unknown as Parameters<typeof load>[0]);

describe("search layout load", () => {
  it("shows the service's status and message when the schema fails", async () => {
    await expect(run(Response.json({ message: "asked for by /api/error" }, { status: 400 }))).rejects.toMatchObject({
      status: 400,
      body: { message: "asked for by /api/error", status: 400 },
    });
  });

  it("is unavailable when the schema cannot be read", async () => {
    await expect(run(new Response("<html>login</html>"))).rejects.toMatchObject({
      status: 503,
      body: { message: "The search service sent an answer that could not be read." },
    });
  });
});
