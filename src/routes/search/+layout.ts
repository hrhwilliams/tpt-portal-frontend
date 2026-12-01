import { error } from "@sveltejs/kit";
import { getSchema } from "$lib/api";
import type { LayoutLoad } from "./$types";

// a layout load reads no search params, so a new search does not refetch the schema
export const load: LayoutLoad = async ({ fetch }) => {
  try {
    return { schema: await getSchema(fetch) };
  } catch (e) {
    error(503, e instanceof Error ? e.message : `Could not load the search form from ${__API_BASE__}.`);
  }
};
