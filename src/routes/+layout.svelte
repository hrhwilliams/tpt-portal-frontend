<script lang="ts">
  import favicon from "$lib/assets/favicon.svg";
  import arctos from "$lib/assets/arctos.svg";
  import "@fontsource-variable/inter";
  import interLatin from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
  import { browser } from "$app/environment";
  import { resolve } from "$app/paths";

  let { children } = $props();

  // The inline script in app.html has already applied the stored choice, so the
  // document is the source of truth here rather than a separate default.
  let dark = $state(browser && document.documentElement.dataset.theme === "dark");

  function toggleTheme() {
    dark = !dark;
    const theme = dark ? "dark" : "light";
    document.documentElement.dataset.theme = theme;

    try {
      localStorage.setItem("theme", theme);
    } catch {
      // storage can be blocked; the choice still holds for this page
    }
  }
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
  <link rel="preload" href={interLatin} as="font" type="font/woff2" crossorigin="anonymous" />
</svelte:head>

<header>
  <a class="brand" href={resolve("/")}><img class="logo" src={arctos} alt="" />Arctos reciprocal relationship portal</a>
  <nav><a href={resolve("/search")}>Search</a></nav>
  <button type="button" class="theme" onclick={toggleTheme} aria-pressed={dark}>
    {dark ? "Light" : "Dark"} mode
  </button>
</header>

<main>
  {@render children()}
</main>

<footer>
  <span>
    Created using Arctos data. Visit <a target="_blank" href="https://arctosdb.org/about/"
      >https://arctosdb.org/about ↗</a
    > to learn more.
  </span>
  <span>
    Submit bug reports to
    <a target="_blank" href="https://github.com/ArctosDB/reciprocal-relationship-portal/issues"
      >https://github.com/ArctosDB/reciprocal-relationship-portal/issues ↗</a
    >.
  </span>
</footer>

<style>
  /* The theme is the header toggle's choice alone, never the system's. */
  :global(:root) {
    --bg: #ffffff;
    --panel: #f7f7f5;
    --line: #d8d6d1;
    --fg: #1b1a18;
    --muted: #6a6862;
    --accent: #3b6ea5;
    --accent-soft: #dbe7f3;
    /* one row of three 15px dots, 100px apart; an SVG image can't read CSS variables, so each theme has its own */
    --dots: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='100'%3E%3Cg fill='%23f6f5f3'%3E%3Ccircle cx='50' cy='50' r='7.5'/%3E%3Ccircle cx='150' cy='50' r='7.5'/%3E%3Ccircle cx='250' cy='50' r='7.5'/%3E%3C/g%3E%3C/svg%3E");
    /* the bear from $lib/assets/arctos.svg, in a pale blue */
    --bear: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 502 575'%3E%3Cpath fill='%23e6eef6' d='M0 26C0 24 10 0 14 0C50 0 72 25 112 24C144 24 152 46 199 48C238 50 238 76 226 80C205 77 213 83 244 96C394 160 496 244 501 519V575H237C255 534 270 479 245 466C217 471 191 506 190 575H37C121 501 170 384 156 265C143 202 34 123 0 34Z'/%3E%3C/svg%3E");
    color-scheme: light;
    /* a bear a quarter of the window wide in its bottom-right corner. It is fixed to the window, so it
       lines up across every element that draws it: body (in the gutters), header, main and footer */
    --bear-layer: var(--bear) right bottom / 25vw auto no-repeat fixed;
    /* one 15px/1.5 line + input padding + border; shared by inputs, selects and the row remove button */
    --control-h: calc(22.5px + 0.7rem + 2px);
  }
  :global(:root[data-theme="dark"]) {
    --bg: #16181a;
    --panel: #1e2124;
    --line: #34383d;
    --fg: #e7e5e1;
    --muted: #9a9891;
    --accent: #7fb0e0;
    --accent-soft: #26364a;
    --dots: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='100'%3E%3Cg fill='%231b1d20'%3E%3Ccircle cx='50' cy='50' r='7.5'/%3E%3Ccircle cx='150' cy='50' r='7.5'/%3E%3Ccircle cx='250' cy='50' r='7.5'/%3E%3C/g%3E%3C/svg%3E");
    --bear: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 502 575'%3E%3Cpath fill='%231d2733' d='M0 26C0 24 10 0 14 0C50 0 72 25 112 24C144 24 152 46 199 48C238 50 238 76 226 80C205 77 213 83 244 96C394 160 496 244 501 519V575H237C255 534 270 479 245 466C217 471 191 506 190 575H37C121 501 170 384 156 265C143 202 34 123 0 34Z'/%3E%3C/svg%3E");
    color-scheme: dark;
  }
  :global(*, *::before, *::after) {
    box-sizing: border-box;
  }
  :global(body) {
    margin: 0;
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    background: var(--bear-layer) var(--bg);
    color: var(--fg);
    font:
      350 15px/1.5 "Inter Variable",
      Arial,
      sans-serif;
  }
  /* three columns of dots in each gutter, shown only once each gutter is at least 300px wide */
  @media (min-width: calc(62rem + 600px)) {
    :global(body) {
      /* puts the 300px strip's centre in the middle of the gutter, (100% - 62rem) / 4 from the edge;
         a percentage here is a share of (body width - 300px), hence the odd constants */
      --dots-x: calc(25% - 15.5rem - 75px);
      /* the first layer is drawn on top, so the bear covers the dots. The dot rows are moved down 50px,
         so the first one the ~46px header leaves visible is at 100px */
      background:
        var(--bear-layer),
        var(--dots) left var(--dots-x) top 50px / 300px 100px repeat-y,
        var(--dots) right var(--dots-x) top 50px / 300px 100px repeat-y,
        var(--bg);
      background-attachment: fixed;
    }
  }
  header {
    font-family:
      system-ui,
      -apple-system,
      "Segoe UI",
      sans-serif;
    font-weight: 400;
  }
  :global(h1, h2, h3, h4, h5, h6, legend:not(.lbl)) {
    font-family: "Inter Variable", system-ui, sans-serif;
  }
  :global(input, select, button) {
    font: inherit;
    color: inherit;
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 5px;
    padding: 0.35rem 0.45rem;
  }

  :global(select, input:not([type="checkbox"], [type="radio"])) {
    height: var(--control-h);
  }

  :global(button) {
    cursor: pointer;
    background-color: var(--btn-bg, var(--panel));
  }
  :global(.panel) {
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 0.8rem 1rem;
    background: var(--panel);
    --btn-bg: var(--bg);
  }
  :global(.panel.errors) {
    border-color: #b4544a;
  }
  /* a tint over whatever background the button has; the multiselect trigger acts as a select, which has no hover */
  :global(button:not(.trigger, :disabled):hover) {
    background-image: linear-gradient(color-mix(in srgb, var(--fg) 7%, transparent) 0 0);
  }
  :global(button.primary) {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
    font-weight: 600;
    padding: 0.4rem 1.1rem;
  }
  :global(input:disabled, select:disabled, button:disabled) {
    opacity: 0.5;
    cursor: not-allowed;
  }
  :global(code) {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
  :global(a) {
    color: var(--accent);
  }
  :global(.rows) {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  :global(form label, .field) {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }
  :global(.grow) {
    flex: 1;
    min-width: 0;
  }
  :global(.lbl) {
    font-size: 0.75rem;
    color: var(--muted);
  }
  :global(.note) {
    margin: 0.5rem 0 0;
    font-size: 0.8rem;
    color: var(--muted);
    max-width: 78ch;
  }
  :global(.floating-panel) {
    position: absolute;
    z-index: 20;
    top: 100%;
    left: 0;
    right: 0;
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 6px;
    box-shadow: 0 6px 18px rgb(0 0 0 / 18%);
  }
  :global(.combo) {
    position: relative;
  }
  :global(.combo input) {
    width: 100%;
  }
  :global(.combo ul) {
    margin: 2px 0 0;
    padding: 0;
    list-style: none;
    max-height: 15rem;
    overflow-y: auto;
  }
  :global(.combo li button) {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    width: 100%;
    text-align: left;
    border: 0;
    background: none;
    padding: 0.35rem 0.55rem;
    cursor: pointer;
    font: inherit;
    color: inherit;
  }
  :global(.combo li button.active) {
    background: var(--accent-soft);
  }
  :global(.combo .name) {
    font-weight: 600;
  }
  :global(.combo .meta) {
    font-size: 0.78rem;
    color: var(--muted);
    white-space: nowrap;
  }
  :global(.combo .none) {
    padding: 0.45rem 0.55rem;
    font-size: 0.82rem;
    color: var(--muted);
  }
  header {
    position: sticky;
    top: 0;
    z-index: 30;
    background: var(--bear-layer) var(--bg);
    display: flex;
    gap: 1.5rem;
    align-items: baseline;
    padding: 0.7rem 1.2rem;
    border-bottom: 1px solid var(--line);
  }
  /* jumps to an anchor, such as the results, land below the sticky header */
  :global(html) {
    scroll-padding-top: 3.5rem;
  }
  .brand {
    font-weight: 700;
    text-decoration: none;
    color: var(--fg);
  }
  .theme {
    margin-left: auto;
    font-size: 0.82rem;
    padding: 0.25rem 0.6rem;
  }
  main {
    flex: 1;
    width: 100%;
    max-width: 62rem;
    margin: 0 auto;
    padding: 1.2rem;
    background: var(--bear-layer) var(--bg);
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.4rem 1.5rem;
    padding: 0.9rem 1.2rem;
    border-top: 1px solid var(--line);
    background: var(--bear-layer) var(--bg);
    font-size: 0.82rem;
  }
  footer a {
    color: var(--muted);
  }
  /* ~80% of the header's height; negative margins keep it from growing the line */
  .logo {
    height: 2.4rem;
    margin: -0.6rem 0.5rem -0.6rem 0;
    vertical-align: middle;
  }
</style>
