// Drizzle schema for this space: the explorer's persistent discovery log.
// One row per body the player has reached and logged (planet, dwarf planet,
// or feature moon). The catalog of bodies and their discoveries lives in the
// client; this table only records which ones the player has found, and how
// (landed on the surface vs. scanned from orbit).

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const discoveries = sqliteTable("discoveries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  bodyId: text("body_id").notNull().unique(),
  method: text("method", { enum: ["landed", "orbit"] }).notNull(),
  discoveredAt: integer("discovered_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
