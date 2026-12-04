import { expect, test } from "@playwright/test";

/**
 * Covers the interaction the static checks cannot see: clicking. Every one of
 * these goes through a `bind:` path, and that path has broken once already.
 * The URL is the whole request, so these assert on the URL, not on hits.
 *
 * By default these run against tests/stub-api.ts, which serves a saved schema
 * and empty results. Tests that need real records are tagged `@live` and are
 * skipped unless `LIVE=1`, which runs everything against the real service.
 */

/** There are several MultiSelects and the results box also uses `.panel`. */
const trigger = (id: string) => `[aria-controls="${id}-list"]`;
const panel = (id: string) => `#${id}-list`;

/** "Advanced", "+ Add attribute" etc. are duplicated across the two attribute
 *  fieldsets — scope to the one the test cares about. */
const detectionAttrs = (page: import("@playwright/test").Page) =>
  page.getByRole("group", { name: "Examined for/detected attributes" });
const otherAttrs = (page: import("@playwright/test").Page) =>
  page.getByRole("group", { name: "Other record attributes" });

/** Clicks before hydration are swallowed — the SSR'd markup has no handlers yet. */
async function open(page: import("@playwright/test").Page, url = "/search") {
  await page.goto(url);
  await page.waitForLoadState("networkidle");
}

test("add / remove rows, and the row count survives submit", async ({ page }) => {
  await open(page);

  const attrs = otherAttrs(page);
  await attrs.getByRole("button", { name: "+ Add attribute" }).click();
  await attrs.getByRole("button", { name: "+ Add attribute" }).click();
  await expect(attrs.getByLabel("Remove this attribute")).toHaveCount(2);

  await attrs.getByLabel("Remove this attribute").first().click();
  await expect(attrs.getByLabel("Remove this attribute")).toHaveCount(1);

  await page.getByRole("button", { name: "+ Add taxon" }).click();
  await expect(page.getByLabel("Remove this taxon")).toHaveCount(1);
});

test("live search: an edit reaches the URL with no Search click, and typing survives it", async ({ page }) => {
  await open(page);

  await page.getByRole("button", { name: "+ Add taxon" }).click();
  await page.getByLabel("Rank").selectOption("genus");
  await page.getByLabel("Name").fill("Sorex");
  await expect(page).toHaveURL(/taxon=genus%7CSorex/);

  // the navigation the first edit triggered must not overwrite a later one
  await page.getByLabel("Name").fill("Sorex cinereus");
  await expect(page).toHaveURL(/taxon=genus%7CSorex\+cinereus/);
  await expect(page.getByLabel("Name")).toHaveValue("Sorex cinereus");
});

test("a taxon row carries its own relationships", async ({ page }) => {
  await open(page);

  await page.getByRole("button", { name: "+ Add taxon" }).click();
  await page.getByLabel("Rank").selectOption("genus");
  await page.getByLabel("Name").fill("Sorex");

  await page.getByRole("button", { name: "Any relationship" }).click();
  await page.getByRole("checkbox", { name: "parasite of", exact: true }).check();
  await page.getByRole("checkbox", { name: "host of parasite" }).check();
  await page.keyboard.press("Escape");

  // third field on the row's own param, so rows cannot misalign
  await expect(page).toHaveURL(/taxon=genus%7CSorex%7Cparasite\+of%3B\+host\+of\+parasite/);

  // and a pasted link puts them back in the row
  await open(page, "/search?taxon=genus%7CSorex%7Cate");
  await expect(page.locator('[aria-controls="taxon-relations-0-list"] .label')).toHaveText("ate");
});

test("a taxon row starts at scientific name, and a new rank clears the name", async ({ page }) => {
  await open(page);

  await page.getByRole("button", { name: "+ Add taxon" }).click();
  await expect(page.getByLabel("Rank")).toHaveValue("scientific_name");

  await page.getByLabel("Name").fill("Sorex cinereus");
  await page.getByLabel("Rank").selectOption("genus");
  await expect(page.getByLabel("Name")).toHaveValue("");
});

test("a taxon row carries several related taxa", async ({ page }) => {
  await open(page, "/search?taxon=genus%7CSorex%7Chost+of+parasite");

  // the related taxa are hidden until the row has a relationship to hang them on
  for (const [i, [rank, name]] of [
    ["family", "Ixodidae"],
    ["genus", "Aus"],
  ].entries()) {
    await page.getByRole("button", { name: "+ Add related taxon" }).click();
    await page.locator(`#related-rank-0-${i}`).selectOption(rank);
    await page.locator(`#related-name-0-${i}`).fill(name);
  }

  // rank and name per related taxon, appended after the relations segment
  await expect(page).toHaveURL(/taxon=genus%7CSorex%7Chost\+of\+parasite%7Cfamily%7CIxodidae%7Cgenus%7CAus/);

  // and a pasted link puts them back, expanded
  await open(page, "/search?taxon=genus%7CSorex%7Cate%7Cfamily%7CIxodidae");
  await expect(page.locator("#related-rank-0-0")).toHaveValue("family");
  await expect(page.locator("#related-name-0-0")).toHaveValue("Ixodidae");
});

test("the summary is the landing tab, and the previews are behind it", { tag: "@live" }, async ({ page }) => {
  await open(page, "/search?taxon=genus%7CSorex");

  await expect(page.getByRole("tab", { name: "Summary" })).toHaveAttribute("aria-selected", "true");
  // the summary's facet tables have no header; the records preview does
  await expect(page.locator("table:has(thead) tbody tr")).toHaveCount(0);
  // each summarised table carries its own export, beside its count
  await expect(page.getByRole("link", { name: "Export as CSV" }).first()).toHaveAttribute("href", /duckdb\/download/);
  await expect(page.getByRole("button", { name: "Copy search URL" })).toBeVisible();

  await page.getByRole("tab", { name: /^Records/ }).click();
  await expect(page).toHaveURL(/tab=records/);
  await expect(page.locator("tbody tr").first()).toBeVisible();
});

test("the summary describes each relationship separately", { tag: "@live" }, async ({ page }) => {
  await open(page, "/search?taxon=genus%7CSorex%7Chost+of+parasite%7Cclass%7CCestoda");

  // its own section, beside the matched records' one, not folded into it
  await expect(page.getByRole("heading", { name: /^Records/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^host of parasite records/ })).toBeVisible();
});

test(
  "a relationship search gets a third tab, holding the records related to it",
  { tag: "@live" },
  async ({ page }) => {
    await open(page, "/search?taxon=genus%7CSorex%7Chost+of+parasite%7Cclass%7CCestoda&tab=records");

    const related = page.getByRole("tab", { name: /host of parasite/ });
    await expect(related).toHaveAttribute("aria-selected", "false");

    // tab 1 holds the hosts
    const host = page.locator("tbody tr").first();
    await expect(host).toContainText("Sorex");
    const hostGuid = await host.getByRole("link").first().textContent();

    await related.click();
    await expect(related).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/tab=host\+of\+parasite/);

    // tab 2 holds their cestodes, as records of their own
    const parasite = page.locator("tbody tr").first();
    await expect(parasite).toContainText("Cestoda");
    await expect(parasite.getByRole("link").first()).not.toHaveText(hostGuid ?? "");
    await expect(parasite.getByRole("link").first()).toHaveAttribute("href", /arctos\.database\.museum/);
  },
);

test("Search sends the query at once and scrolls to the results", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 600 });
  await open(page);

  await page.locator("#collected-from, input[type=date]").first().fill("2000-01-01");
  await page.getByRole("button", { name: "Search", exact: true }).click();

  await expect(page).toHaveURL(/from=2000-01-01/);
  await expect(page.getByRole("tab", { name: "Summary" })).toBeInViewport();
});

test("a search link opened from outside lands on its results, but a reload keeps its place", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 600 });
  await open(page, "/search?taxon=genus%7CSorex");
  await expect(page.getByRole("tab", { name: "Summary" })).toBeInViewport();

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.reload();
  await page.waitForLoadState("networkidle");
  // long enough for a smooth scroll to have moved, had one started
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("the bare search page stays at the top", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 600 });
  await open(page);
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("clicking a summary value toggles it in the matching filter", { tag: "@live" }, async ({ page }) => {
  await open(page, "/search?taxon=genus%7CSorex");

  const records = page.getByRole("tab", { name: /^Records/ }).locator(".tally");
  const count = async () => Number((await records.textContent())?.replace(/[^\d]/g, ""));
  const before = await count();
  const canada = page
    .locator(".facet", { has: page.getByRole("heading", { name: "Countries" }) })
    .getByRole("button", { name: "Canada" });

  await canada.click();
  await expect(page).toHaveURL(/country=Canada/);
  await expect(page.getByRole("tab", { name: "Summary" })).toHaveAttribute("aria-selected", "true");
  await expect(canada).toHaveAttribute("aria-pressed", "true");
  await expect.poll(count).toBeLessThan(before);

  await canada.click();
  await expect(page).not.toHaveURL(/country=/);
});

test("clicking a taxon in the summary narrows the taxon row to it, and back", { tag: "@stub" }, async ({ page }) => {
  await open(page, "/search?taxon=genus%7CSorex%7Chost+of+parasite");

  const taxa = page.locator(".facet", { has: page.getByRole("heading", { name: "Taxa" }) });
  const cinereus = taxa.getByRole("button", { name: "Sorex cinereus", exact: true });
  const monticolus = taxa.getByRole("button", { name: "Sorex monticolus", exact: true });

  await cinereus.click();
  await expect(page).toHaveURL(/taxon=scientific_name%7CSorex\+cinereus%7Chost\+of\+parasite(&|$)/);
  await expect(cinereus).toHaveAttribute("aria-pressed", "true");
  // no longer matched, but still listed so a sibling can be picked
  await expect(monticolus).toHaveAttribute("aria-pressed", "false");

  await monticolus.click();
  await expect(page).toHaveURL(/scientific_name%7CSorex\+cinereus.*scientific_name%7CSorex\+monticolus/);

  await cinereus.click();
  await monticolus.click();
  await expect(page).toHaveURL(/taxon=genus%7CSorex%7Chost\+of\+parasite(&|$)/);
});

test(
  "a long synonym list shows five names, expands to the rest, and collapses again",
  { tag: "@stub" },
  async ({ page }) => {
    await open(page, "/search?taxon=genus%7CSorex&synonyms=yes");

    const echo = page.locator(".echo");
    const collapsed = "Genus Sorex (also Amphimygale, Amphiosorex, Amphisorex, Asorex, Atophyrax and 2 others…).";
    await expect(echo).toHaveText(collapsed);

    await echo.getByRole("button", { name: "2 others…" }).click();
    await expect(echo).toHaveText(
      "Genus Sorex (also Amphimygale, Amphiosorex, Amphisorex, Asorex, Atophyrax, Corsira, Dolgovia collapse).",
    );

    await echo.getByRole("button", { name: "collapse" }).click();
    await expect(echo).toHaveText(collapsed);
  },
);

test(
  "searching an accepted name credits its source, which links to its references",
  { tag: "@stub" },
  async ({ page }) => {
    await open(page, "/search?taxon=genus%7CSorex&synonyms=yes");

    const line = page.locator(".synonyms > div").first();
    await expect(line).toHaveText(
      "Sorex Linnaeus, 1758 is the accepted name in ITIS (click for references) and Catalogue of Life (2026-10-16 XR).",
    );
    await expect(line.getByRole("link", { name: "ITIS (click for references)", exact: true })).toHaveAttribute(
      "href",
      /itis\.gov/,
    );
    await expect(line.getByRole("link", { name: "Catalogue of Life (2026-10-16 XR)" })).toHaveAttribute(
      "href",
      "https://www.catalogueoflife.org/",
    );
  },
);

test("searching a synonym names its accepted name and source", { tag: "@stub" }, async ({ page }) => {
  await open(page, "/search?taxon=genus%7CCorsira&synonyms=yes");

  await expect(page.locator(".synonyms > div").first()).toHaveText(
    "Corsira is a synonym of Sorex Linnaeus, 1758 in ITIS (click for references) and Catalogue of Life (2026-10-16 XR).",
  );
});

test("the taxa of a search on several taxon rows are not clickable", { tag: "@stub" }, async ({ page }) => {
  await open(page, "/search?taxon=genus%7CSorex&taxon=genus%7CMyodes");

  const taxa = page.locator(".facet", { has: page.getByRole("heading", { name: "Taxa" }) });
  await expect(taxa.getByText("Sorex cinereus")).toBeVisible();
  await expect(taxa.getByRole("button")).toHaveCount(0);
});

test("each relationship gets a tab of its own", { tag: "@live" }, async ({ page }) => {
  await open(page, "/search?taxon=genus%7CSorex%7Ccollected+with%3B+host+of+parasite&tab=collected+with");

  const collected = page.getByRole("tab", { name: /collected with/ });
  const parasites = page.getByRole("tab", { name: /host of parasite/ });
  await expect(page.getByRole("tab")).toHaveCount(4);
  await expect(collected).toHaveAttribute("aria-selected", "true");
  await expect(parasites).toHaveAttribute("aria-selected", "false");

  const tally = async (tab: typeof collected) =>
    Number((await tab.locator(".tally").textContent())?.replace(/[^\d]/g, ""));
  expect(await tally(collected)).toBeGreaterThan(0);
  expect(await tally(parasites)).toBeGreaterThan(await tally(collected));

  await expect(page.getByRole("link", { name: "Export as CSV" })).toHaveAttribute("href", /tab=collected\+with/);
});

test("the export follows the open tab", { tag: "@live" }, async ({ page }) => {
  await open(page, "/search?taxon=genus%7CSorex%7Chost+of+parasite%7Cclass%7CCestoda&tab=records&page=2");

  const csv = page.getByRole("link", { name: "Export as CSV" });
  await expect(csv).toHaveAttribute("href", /duckdb\/download/);
  await expect(csv).not.toHaveAttribute("href", /tab=/);

  await page.getByRole("tab", { name: /host of parasite/ }).click();
  await expect(csv).toHaveAttribute("href", /tab=host\+of\+parasite/);

  // an export covers the whole tab, not the page being looked at
  await expect(csv).not.toHaveAttribute("href", /page=/);
});

test("each tab reports and pages its own count", { tag: "@live" }, async ({ page }) => {
  await open(page, "/search?taxon=genus%7CSorex%7Chost+of+parasite%7Cclass%7CCestoda");

  const records = page.getByRole("tab", { name: /^Records/ }).locator(".tally");
  const related = page.getByRole("tab", { name: /host of parasite/ }).locator(".tally");
  const hosts = Number((await records.textContent())?.replace(/[^\d]/g, ""));
  const parasites = Number((await related.textContent())?.replace(/[^\d]/g, ""));

  // no arithmetic ties the two: parasites are shared between hosts, and hosts carry several
  expect(hosts).toBeGreaterThan(0);
  expect(parasites).toBeGreaterThan(0);

  // the heading follows the open tab; the summary, open first, has none
  await page.getByRole("tab", { name: /^Records/ }).click();
  await expect(page.getByRole("heading", { level: 2 })).toContainText(hosts.toLocaleString());
  await page.getByRole("tab", { name: /host of parasite/ }).click();
  await expect(page.getByRole("heading", { level: 2 })).toContainText(parasites.toLocaleString());

  // and paging the related tab does not repeat the first page
  const firstOnPageOne = await page.locator("tbody tr").first().textContent();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page).toHaveURL(/tab=host\+of\+parasite/);
  await expect(page.locator("tbody tr").first()).not.toHaveText(firstOnPageOne ?? "");
});

test("a filter narrows both tabs", { tag: "@live" }, async ({ page }) => {
  const taxon = "taxon=genus%7CSorex%7Chost+of+parasite%7Cclass%7CCestoda";
  const tally = page.getByRole("tab", { name: /host of parasite/ }).locator(".tally");

  await open(page, `/search?${taxon}`);
  const unfiltered = Number((await tally.textContent())?.replace(/[^\d]/g, ""));

  // the related records come from the matched records, so narrowing those narrows these
  await open(page, `/search?${taxon}&from=2000-01-01&to=2010-01-01`);
  const filtered = Number((await tally.textContent())?.replace(/[^\d]/g, ""));

  expect(filtered).toBeGreaterThan(0);
  expect(filtered).toBeLessThan(unfiltered);
});

test("switching tabs starts the new one at page 1", async ({ page }) => {
  await open(page, "/search?taxon=genus%7CSorex%7Chost+of+parasite&page=3");

  await page.getByRole("tab", { name: /host of parasite/ }).click();
  await expect(page).not.toHaveURL(/page=/);
});

test("a search with no relationship gets no related tab", async ({ page }) => {
  await open(page, "/search?taxon=genus%7CSorex");
  await expect(page.getByRole("tab")).toHaveCount(2);
});

test("the map link follows the open tab", { tag: "@live" }, async ({ page }) => {
  await open(page, "/search?taxon=genus%7CSorex%7Chost+of+parasite%7Cclass%7CCestoda&tab=records&page=2");

  const mapLink = page.getByRole("link", { name: /BerkeleyMapper/ });
  const tabfileOf = async () => {
    const href = (await mapLink.getAttribute("href")) ?? "";
    const params = new URL(href).searchParams;

    expect(href).toContain("berkeleymapper.berkeley.edu");
    // both files are served by the API, wherever it lives
    expect(params.get("configfile")).toMatch(/^https?:\/\/.+\/api\/duckdb\/berkeleymapper\.xml$/);
    expect(new URL(params.get("tabfile") ?? "").origin).toBe(new URL(params.get("configfile") ?? "").origin);
    return params.get("tabfile") ?? "";
  };

  let tabfile = await tabfileOf();
  // the whole export of the open tab, in the mapper's column preset
  expect(new URL(tabfile).searchParams.get("cols")).toBe("map");
  expect(tabfile).toContain("/api/duckdb/download?");
  expect(tabfile).not.toContain("tab=");
  expect(tabfile).not.toContain("page=");

  await page.getByRole("tab", { name: /host of parasite/ }).click();
  // the tab reaches the mapper through the encoded tab file URL
  await expect(mapLink).toHaveAttribute("href", /tab%3Dhost%2Bof%2Bparasite/);
  tabfile = await tabfileOf();
  expect(tabfile).toContain("tab=host+of+parasite");
});

test("paging: Next advances the page, and editing a filter returns to page 1", { tag: "@live" }, async ({ page }) => {
  await open(page, "/search?taxon=genus%7CSorex&tab=records");

  const firstRow = page.locator("tbody tr").first();
  const rowOnPageOne = await firstRow.textContent();

  await page.getByRole("button", { name: "Next" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(firstRow).not.toHaveText(rowOnPageOne ?? "");

  // a different result set makes the old page number meaningless
  await page.getByLabel("Name").fill("Peromyscus");
  await expect(page).toHaveURL(/taxon=genus%7CPeromyscus/);
  await expect(page).not.toHaveURL(/page=/);
});

test("a composed search reaches the URL and the query", async ({ page }) => {
  await open(page);

  await page.getByRole("button", { name: "+ Add taxon" }).click();
  await page.getByLabel("Rank").selectOption("genus");
  await page.getByLabel("Name").fill("Sorex");

  const attrs = detectionAttrs(page);
  await attrs.getByRole("button", { name: "+ Add attribute" }).click();
  await attrs.getByLabel("Attribute", { exact: true }).selectOption("detected");

  // controlled vocabulary -> MultiSelect, so several values can be picked
  await attrs.getByRole("button", { name: "Any value" }).click();
  await attrs.getByRole("checkbox", { name: "ectoparasite", exact: true }).check();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Search", exact: true }).click();

  await expect(page).toHaveURL(/taxon=genus%7CSorex/);
  await expect(page).toHaveURL(/attr=detected%7Cectoparasite/);
});

test("several values on one attribute row OR together", async ({ page }) => {
  await open(page);

  const attrs = detectionAttrs(page);
  await attrs.getByRole("button", { name: "+ Add attribute" }).click();
  await attrs.getByLabel("Attribute", { exact: true }).selectOption("detected");
  await attrs.getByRole("button", { name: "Any value" }).click();
  await attrs.getByRole("checkbox", { name: "ectoparasite: flea" }).check();
  await attrs.getByRole("checkbox", { name: "ectoparasite: louse" }).check();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/ectoparasite%3A\+flea%7Cectoparasite%3A\+louse/);
});

test("a free-text attribute type keeps a single text input", async ({ page }) => {
  await open(page);

  const attrs = otherAttrs(page);
  await attrs.getByRole("button", { name: "+ Add attribute" }).click();
  await attrs.getByLabel("Attribute", { exact: true }).selectOption("age");

  await expect(attrs.getByRole("button", { name: "Any value" })).toHaveCount(0);
  await attrs.getByLabel(/^Value/).fill("adult");
  await page.getByRole("button", { name: "Search", exact: true }).click();

  await expect(page).toHaveURL(/attr=age%7Cadult/);
});

test("an attribute with no value searches for the type alone", async ({ page }) => {
  await open(page);

  const attrs = detectionAttrs(page);
  await attrs.getByRole("button", { name: "+ Add attribute" }).click();
  await attrs.getByLabel("Attribute", { exact: true }).selectOption("examined for");
  await page.getByRole("button", { name: "Search", exact: true }).click();

  await expect(page).toHaveURL(/attr=examined\+for(&|$)/);
});

test("NOT, AND/OR and method are hidden until Advanced is on", async ({ page }) => {
  await open(page, "/search?attr=detected%7Cectoparasite&attr=detected%7Cendoparasite");

  const advanced = detectionAttrs(page).getByRole("checkbox", { name: "Advanced" });
  await expect(advanced).not.toBeChecked();
  await expect(page.getByLabel("Method contains")).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "NOT" })).toHaveCount(0);
  await expect(page.getByRole("radio", { name: /^OR/ })).toHaveCount(0);

  await advanced.check();
  await expect(page.getByLabel("Method contains")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "NOT" })).toHaveCount(2);
});

test("a link using advanced options opens expanded", async ({ page }) => {
  await open(page, "/search?attr=%21detected%7Cectoparasite");
  await expect(detectionAttrs(page).getByRole("checkbox", { name: "Advanced" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "NOT" })).toBeChecked();
});

test("switching Advanced off discards its filters", async ({ page }) => {
  await open(page, "/search?attr=detected%7Cectoparasite&attr=detected%7Cendoparasite&attr_op=or");

  await detectionAttrs(page).getByRole("checkbox", { name: "Advanced" }).uncheck();
  await page.getByRole("button", { name: "Search", exact: true }).click();

  await expect(page).not.toHaveURL(/attr_op=or/);
});

test("NOT disables the method input", async ({ page }) => {
  await open(page, "/search?attr=examined+for%7Cectoparasite&method=comb");

  const method = page.getByLabel("Method contains");
  await expect(method).toBeEnabled();

  await page.getByRole("checkbox", { name: "NOT" }).check();
  await expect(method).toBeDisabled();
  await expect(page.getByText("Method is unavailable")).toBeVisible();
});

test("AND/OR toggle reaches the URL", async ({ page }) => {
  await open(page, "/search?attr=detected%7Cectoparasite&attr=detected%7Cendoparasite");

  await detectionAttrs(page).getByRole("checkbox", { name: "Advanced" }).check();
  await detectionAttrs(page).locator('input[type="radio"][value="or"]').check();
  await page.getByRole("button", { name: "Search", exact: true }).click();

  await expect(page).toHaveURL(/attr_op=or/);
});

test("AND/OR spans both attribute lists, so one row in each still shows it", async ({ page }) => {
  await open(page, "/search?attr=detected%7Cectoparasite&attr=sex%7Cfemale&attr_op=or");

  await expect(detectionAttrs(page).locator('input[type="radio"][value="or"]')).toBeChecked();
  await detectionAttrs(page).locator('input[type="radio"][value="and"]').check();
  await page.getByRole("button", { name: "Search", exact: true }).click();

  await expect(page).not.toHaveURL(/attr_op=or/);
});

test("collection multi-select: checked float to the top, label truncates at two", async ({ page }) => {
  await open(page);

  await page.getByRole("button", { name: "Any collection" }).click();
  // opening focuses the filter, so typing works without clicking into it
  await expect(page.getByPlaceholder(/Type to filter/)).toBeFocused();
  await page.keyboard.type("MSB");

  for (const name of ["MSB:Mamm", "MSB:Para", "MSB:Bird"]) {
    await page.getByRole("checkbox", { name: new RegExp(`^${name}`) }).check();
  }

  // checked group is rendered before the divider
  const items = page.locator(`${panel("collections")} li`);
  const firstThree = await items.locator(".txt").evaluateAll((els) => els.slice(0, 3).map((e) => e.textContent));
  expect(firstThree).toEqual(["MSB:Mamm", "MSB:Para", "MSB:Bird"]);
  await expect(page.locator(`${panel("collections")} hr`)).toHaveCount(1);

  await page.keyboard.press("Escape");
  await expect(page.locator(`${trigger("collections")} .label`)).toHaveText("MSB:Mamm, MSB:Para, …");

  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/prefix=MSB%3AMamm&prefix=MSB%3APara&prefix=MSB%3ABird/);
});

test("Clear empties the collection selection", async ({ page }) => {
  await open(page, "/search?prefix=MSB%3AMamm&prefix=MSB%3APara");

  await page.getByRole("button", { name: "MSB:Mamm, MSB:Para" }).click();
  const clear = page.getByRole("button", { name: "Clear all" });
  await clear.click();

  await expect(page.locator(`${trigger("collections")} .label`)).toHaveText("Any collection");
  await expect(clear).toHaveCount(0);
});

test("taxon autocomplete suggests and fills", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "+ Add taxon" }).click();
  await page.getByLabel("Name").fill("Sor");

  // scoped to the combobox listbox — a <select>'s <option>s also carry role=option
  const option = page.getByRole("listbox").getByRole("option").first();
  await expect(option).toBeVisible();
  await option.click();
  await expect(page.getByLabel("Name")).not.toHaveValue("Sor");
});
