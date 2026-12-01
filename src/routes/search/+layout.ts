import { error } from "@sveltejs/kit";
import { attempt, getSchema } from "$lib/api";
import type { LayoutLoad } from "./$types";

// a layout load reads no search params, so a new search does not refetch the schema
export const load: LayoutLoad = async ({ fetch }) => {
  const schema = await attempt(getSchema(fetch));
  if (schema.failure) error(503, schema.failure);
  return { schema: schema.value };
};
