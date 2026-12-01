import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import ResultTable from "./ResultTable.svelte";

afterEach(cleanup);
// jsdom lays nothing out, so it has no element scrolling
Element.prototype.scrollTo = () => {};

const ROWS = [
  {
    guid: "MSB:Mamm:1",
    related_guids: ["MSB:Para:1", "MSB:Para:2"],
    relations: [{ relation: "host of", guid: "MSB:Para:1" }, { relation: "host of" }],
    media: '["a.jpg", "b.jpg"]',
    remarks: null,
  },
];

const show = (rows: Record<string, unknown>[] = ROWS) =>
  render(ResultTable, { props: { rows, columns: ["guid", "related_guids", "relations", "media", "remarks"] } });

describe("ResultTable", () => {
  it("links each guid to Arctos, one link per guid in a list", () => {
    show();
    const links = screen.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")]);
    expect(links).toEqual([
      ["MSB:Mamm:1", "https://arctos.database.museum/guid/MSB:Mamm:1"],
      ["MSB:Para:1", "https://arctos.database.museum/guid/MSB:Para:1"],
      ["MSB:Para:2", "https://arctos.database.museum/guid/MSB:Para:2"],
    ]);
  });

  it("counts a JSON cell's entries until its row is expanded, then tables them", async () => {
    show();
    expect(screen.getAllByText("…(click to expand 2 entries)")).toHaveLength(2);
    expect(screen.queryAllByRole("table")).toHaveLength(1);

    await fireEvent.click(screen.getByText("MSB:Mamm:1").closest("td")!);
    const [, relations, media] = screen.getAllByRole("table");
    expect(
      within(relations)
        .getAllByRole("columnheader")
        .map((h) => h.textContent),
    ).toEqual(["relation", "guid"]);
    expect(
      within(media)
        .getAllByRole("cell")
        .map((c) => c.textContent),
    ).toEqual(["a.jpg", "b.jpg"]);

    await fireEvent.click(screen.getByText("MSB:Mamm:1").closest("td")!);
    expect(screen.queryAllByRole("table")).toHaveLength(1);
  });

  it("collapses when new rows arrive", async () => {
    const { rerender } = show();
    await fireEvent.click(screen.getByText("MSB:Mamm:1").closest("td")!);
    await rerender({ rows: [{ ...ROWS[0], guid: "MSB:Mamm:2" }] });
    expect(screen.queryAllByRole("table")).toHaveLength(1);
  });
});
