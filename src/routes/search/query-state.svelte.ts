import { untrack } from "svelte";
import { goto } from "$app/navigation";
import { resolve } from "$app/paths";
import { hasNegatedRow, toParams } from "$lib/query";
import { EMPTY_QUERY, type SearchQuery } from "$lib/types";

export type Navigate = (search: string, opts?: Parameters<typeof goto>[1]) => Promise<void>;

export class SearchQueryState {
  #query = $state<SearchQuery>(EMPTY_QUERY);
  #advanced = $state(false);
  #lastSent: string;
  #goto: Navigate;

  constructor(
    getQuery: () => SearchQuery,
    navigate: Navigate = (search, opts) => goto(resolve(`/search?${search}`), opts),
  ) {
    this.#goto = navigate;
    this.#query = untrack(() => structuredClone(getQuery()));
    this.#advanced = untrack(() => this.#usesAdvanced(getQuery()));
    this.#lastSent = untrack(() => toParams(getQuery()).toString());

    // a navigation the form did not make, such as a pasted URL, replaces the query
    $effect(() => {
      const incoming = toParams(getQuery()).toString();
      if (incoming === this.#lastSent) return;
      this.#query = structuredClone(getQuery());
      this.#advanced = this.#usesAdvanced(getQuery());
      this.#lastSent = incoming;
    });

    $effect(() => {
      const params = toParams(this.#query);
      if (params.toString() === this.#lastSent) {
        return;
      }

      // an edited search starts over at page 1
      const sent = toParams({ ...this.#query, page: 1 });

      const timer = setTimeout(() => {
        // the Search button may have sent it already
        if (sent.toString() !== this.#lastSent) {
          this.#navigate(sent, { replaceState: true, keepFocus: true, noScroll: true });
        }
      }, 500);
      return () => clearTimeout(timer);
    });
  }

  #usesAdvanced(s: SearchQuery): boolean {
    return hasNegatedRow(s) || s.parts.some((a) => a.negated) || s.attr_op === "or" || s.method.trim() !== "";
  }

  #navigate(params: URLSearchParams, opts?: Parameters<typeof goto>[1]) {
    this.#query.page = Number(params.get("page") ?? 1) || 1;
    this.#lastSent = params.toString();

    return this.#goto(this.#lastSent, opts);
  }

  /** Sends the query now rather than after the live search's delay; resolves once the results are shown. */
  async search() {
    const params = toParams({ ...this.#query, page: 1 });

    if (params.toString() !== this.#lastSent) {
      await this.#navigate(params, { keepFocus: true, noScroll: true });
    }
  }

  get query() {
    return this.#query;
  }

  get advanced() {
    return this.#advanced;
  }

  /** Prevent hidden inputs from affecting the query */
  toggleAdvanced(on: boolean) {
    this.#advanced = on;
    if (!on) {
      const clear = (attrs: SearchQuery["detectionAttributes"]) => attrs.map((a) => ({ ...a, negated: false }));
      this.#query.detectionAttributes = clear(this.#query.detectionAttributes);
      this.#query.otherAttributes = clear(this.#query.otherAttributes);
      this.#query.parts = clear(this.#query.parts);
      this.#query.attr_op = "and";
      this.#query.method = "";
    }
  }

  /** Each tab pages separately, so a page number from the other one is meaningless. */
  setTab(tab: string) {
    this.#query.tab = tab;
    this.#query.page = 1;
    this.#navigate(toParams(this.#query), { noScroll: true });
  }

  goPage(n: number) {
    this.#navigate(toParams({ ...this.#query, page: n }), { noScroll: true });
  }

  reset() {
    this.#query = structuredClone(EMPTY_QUERY);
    this.#advanced = false;
    this.#navigate(toParams(this.#query));
  }
}
