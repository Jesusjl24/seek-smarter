import { seekAdapter } from "./seek.js";
import { customAdapter } from "./generic.js";
import type { SourceAdapter } from "./types.js";

/** Built-in adapters, by key. New site support is added here. */
export const BUILTIN_ADAPTERS: Record<string, SourceAdapter> = {
  [seekAdapter.key]: seekAdapter,
};

export function adapterFor(source: {
  source_key: string;
  name: string;
}): SourceAdapter {
  return (
    BUILTIN_ADAPTERS[source.source_key] ??
    customAdapter(source.source_key, source.name)
  );
}
