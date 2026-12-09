<script lang="ts">
  import hljs from "highlight.js/lib/core";
  import r from "highlight.js/lib/languages/r";

  hljs.registerLanguage("r", r);

  let { code, language = "r" }: { code: string; language?: string } = $props();

  // hljs's R grammar leaves calls and argument names untagged, so tag them here,
  // and link each library(pkg) to its CRAN page
  let html = $derived(
    hljs
      .highlight(code.trim(), { language })
      .value.replace(
        /library(<span class="hljs-punctuation">\(<\/span>)([\w.]+)/g,
        'library$1<a href="https://cran.r-project.org/package=$2">$2</a>',
      )
      .replace(/([A-Za-z.][\w.]*)(?=<span class="hljs-punctuation">\()/g, '<span class="hljs-title">$1</span>')
      .replace(/([A-Za-z.][\w.]*)(?=\s*<span class="hljs-operator">=<)/g, '<span class="hljs-params">$1</span>'),
  );
</script>

<!-- eslint-disable-next-line svelte/no-at-html-tags -->
<pre><code class="hljs">{@html html}</code></pre>

<style>
  pre {
    margin: 0.5rem 0 1rem;
    padding: 0.8rem 1rem;
    overflow-x: auto;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--panel);
    font-size: 0.85rem;
    line-height: 1.45;
  }
  pre {
    --fn: #45518e;
    --arg: #853535;
    --op: #a11f2a;
    --str: #3f7d3a;
    --num: #464d9d;
  }
  :global(:root[data-theme="dark"]) pre {
    --fn: #d2a8ff;
    --arg: #56d4dd;
    --op: #ff7b72;
    --str: #9ccc8f;
    --num: #e0a868;
  }
  pre :global(.hljs-comment) {
    color: var(--muted);
    font-style: italic;
  }
  pre :global(:is(.hljs-keyword, .hljs-literal)) {
    color: var(--accent);
  }
  pre :global(:is(.hljs-title, .hljs-built_in)) {
    color: var(--fn);
  }
  pre :global(.hljs-params) {
    color: var(--arg);
  }
  pre :global(.hljs-operator) {
    color: var(--op);
  }
  pre :global(.hljs-string) {
    color: var(--str);
  }
  pre :global(.hljs-number) {
    color: var(--num);
  }
</style>
