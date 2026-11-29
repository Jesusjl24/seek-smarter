import type Database from "better-sqlite3";

const cache = new WeakMap<Database.Database, Map<string, Set<string>>>();

/** Column names that really exist on `table`, read from the schema (never from a request). */
export function tableColumns(
  db: Database.Database,
  table: string,
): Set<string> {
  let perDb = cache.get(db);
  if (!perDb) cache.set(db, (perDb = new Map()));
  let cols = perDb.get(table);
  if (!cols) {
    if (!/^[a-z_]+$/.test(table))
      throw new Error(`Invalid table name: ${table}`);
    cols = new Set(
      (
        db.prepare(`PRAGMA table_info(${table})`).all() as Array<{
          name: string;
        }>
      ).map((c) => c.name),
    );
    perDb.set(table, cols);
  }
  return cols;
}

/**
 * Keep only keys from `body` that are real columns of `table` and are not in `protectedKeys`.
 * This stops request bodies from naming SQL columns or overriding ownership fields.
 */
export function pickWritable(
  db: Database.Database,
  table: string,
  body: unknown,
  protectedKeys: string[],
): Record<string, unknown> {
  const cols = tableColumns(db, table);
  const blocked = new Set(protectedKeys);
  const out: Record<string, unknown> = {};
  if (!body || typeof body !== "object" || Array.isArray(body)) return out;
  for (const [key, value] of Object.entries(body as Record<string, unknown>))
    if (cols.has(key) && !blocked.has(key)) out[key] = value;
  return out;
}

export const PIPELINE_STATUSES = new Set([
  "inbox",
  "shortlist",
  "not_fit",
  "applied",
  "screening",
  "interview",
  "final_interview",
  "offer",
  "rejected",
  "withdrawn",
]);
