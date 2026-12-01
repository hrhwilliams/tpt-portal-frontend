import { describe, expect, it } from "vitest";
import { load } from "./+page";

const answer = (path: string) =>
  path === "summary"
    ? { description: [], related: [] }
    : { records: [{ guid: "x" }], column_order: ["guid"], summary: { matched: 1 } };

function service(status = 200) {
  const sent: string[] = [];
  const fetch = async (input: RequestInfo | URL) => {
    const path = new URL(String(input)).pathname.split("/").pop()!;
    sent.push(path);
    const body = status === 200 ? answer(path) : { message: "Internal error.", id: "abc123" };
    return new Response(JSON.stringify(body), { status });
  };
  return { sent, fetch: fetch as typeof globalThis.fetch };
}

const run = (search: string, fetch: typeof globalThis.fetch) =>
  load({ url: new URL(`http://x/search?${search}`), fetch } as Parameters<typeof load>[0]) as Promise<
    Record<string, unknown>
  >;

describe("search load", () => {
  it("sends nothing again when only the tab changes", async () => {
    const { sent, fetch } = service();
    await run("taxon=genus|Sorex", fetch);
    await run("taxon=genus|Sorex&tab=records", fetch);
    expect(sent.sort()).toEqual(["search", "summary"]);
  });

  it("sends a failed request again, and keeps its status and id", async () => {
    const { sent, fetch } = service(500);
    const data = await run("taxon=genus|Myodes", fetch);
    await run("taxon=genus|Myodes&tab=records", fetch);
    expect(sent).toHaveLength(4);
    expect(data.errors).toEqual([{ message: "Internal error.", status: 500, id: "abc123" }]);
    expect(data.summaryError).toEqual({ message: "Internal error.", status: 500, id: "abc123" });
  });
});
