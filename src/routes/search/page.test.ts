import { describe, expect, it } from "vitest";
import { load } from "./+page";

const answer = (path: string) =>
  path === "summary"
    ? { description: [], related: [] }
    : { records: [{ guid: "x" }], column_order: ["guid"], summary: { matched: 1 } };

/** The service, answering every request with `reply`, or the usual answer when it gives none. */
function service(reply: (path: string) => Response | undefined = () => undefined) {
  const sent: string[] = [];
  const fetch = async (input: RequestInfo | URL) => {
    const path = new URL(String(input)).pathname.split("/").pop()!;
    sent.push(path);
    return reply(path) ?? Response.json(answer(path));
  };
  return { sent, fetch: fetch as typeof globalThis.fetch };
}

/** The bodies `/api/error?status=` sends. */
const SERVER_ERROR = {
  error: "Internal Server Error",
  message: "Internal error. Quote id 5ec166ec when reporting it.",
  id: "5ec166ec",
};
const BAD_REQUEST = { error: "Unprocessable Content", message: "asked for by /api/error" };

type Data = Exclude<Awaited<ReturnType<typeof load>>, void>;
const run = (search: string, fetch: typeof globalThis.fetch) =>
  load({ url: new URL(`http://x/search?${search}`), fetch } as Parameters<typeof load>[0]) as Promise<Data>;

describe("search load", () => {
  it("sends nothing again when only the tab changes", async () => {
    const { sent, fetch } = service();
    await run("taxon=genus|Sorex", fetch);
    await run("taxon=genus|Sorex&tab=records", fetch);
    expect(sent.sort()).toEqual(["search", "summary"]);
  });

  it("sends a failed request again, and keeps the service's message, status and id", async () => {
    const { sent, fetch } = service(() => Response.json(SERVER_ERROR, { status: 500 }));
    const data = await run("taxon=genus|Myodes", fetch);
    await run("taxon=genus|Myodes&tab=records", fetch);
    expect(sent).toHaveLength(4);
    const failure = { message: SERVER_ERROR.message, status: 500, id: "5ec166ec" };
    expect(data.records).toEqual({ value: null, failure });
    expect(data.summary).toEqual({ value: null, failure });
  });

  it("fails one table without the others", async () => {
    const { fetch } = service((path) =>
      path === "relations" ? Response.json(BAD_REQUEST, { status: 422 }) : undefined,
    );
    const data = await run("taxon=genus|Sorex|host of parasite", fetch);
    expect(data.records?.value?.matched).toBe(1);
    expect(data.summary?.failure).toBeNull();
    expect(data.related).toEqual([
      { relation: "host of parasite", value: null, failure: { message: BAD_REQUEST.message, status: 422 } },
    ]);
  });

  it("names the status when a proxy answers in place of the service", async () => {
    const { fetch } = service(() => new Response("<html>Bad Gateway</html>", { status: 502 }));
    const data = await run("taxon=genus|Sorex", fetch);
    expect(data.records?.failure).toEqual({ message: "The search service failed (502).", status: 502 });
  });

  it("says so when the service cannot be reached, or its answer read", async () => {
    const down = (await run("taxon=genus|Sorex", (async () => {
      throw new TypeError("fetch failed");
    }) as typeof globalThis.fetch)) as Data;
    expect(down.records?.failure?.message).toMatch(/^Could not reach the search service at /);

    const { fetch } = service(() => new Response("<html>login</html>", { status: 200 }));
    const garbled = await run("taxon=genus|Sorex", fetch);
    expect(garbled.records?.failure?.message).toBe("The search service sent an answer that could not be read.");
  });

  it("lets a bug through rather than showing it as the service's failure", async () => {
    const { fetch } = service((path) => (path === "search" ? Response.json({ records: [] }) : undefined));
    await expect(run("taxon=genus|Sorex", fetch)).rejects.toThrow(TypeError);
  });
});
