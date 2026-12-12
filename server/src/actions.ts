// Actions for System: Sol: the persistent discovery log.
//
// The 3D flight simulation itself is entirely client-side (three.js). The
// server only remembers which bodies the player has logged, so progress
// survives reloads and follows the player across devices.

import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";

const discoveryShape = z.object({
  bodyId: z.string(),
  method: z.enum(["landed", "orbit"]),
  discoveredAt: z.string(),
});

const logResponse = z.object({
  discoveries: z.array(discoveryShape),
});

type LogResponse = z.infer<typeof logResponse>;

export const Actions = {
  getLog: defineAction({
    description:
      "Returns every body the player has logged in System: Sol, oldest first.",
    request: z.object({}),
    response: logResponse,
    async handler(ctx): Promise<LogResponse> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.discoveries)
        .orderBy(asc(schema.discoveries.id));
      return {
        discoveries: rows.map((row) => ({
          bodyId: row.bodyId,
          method: row.method,
          discoveredAt: row.discoveredAt.toISOString(),
        })),
      };
    },
  }),

  logDiscovery: defineAction({
    description:
      "Records that the player reached a body and logged it, either by landing on it or scanning it from orbit. Re-logging the same body is a no-op, except that landing after a scan upgrades the entry to landed.",
    request: z.object({
      bodyId: z.string().min(1).max(40),
      method: z.enum(["landed", "orbit"]),
    }),
    response: z.object({ ok: z.literal(true), alreadyLogged: z.boolean() }),
    async handler(
      ctx,
      args,
    ): Promise<{ ok: true; alreadyLogged: boolean }> {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.discoveries)
        .limit(100);
      const prev = existing.find((row) => row.bodyId === args.bodyId);
      if (prev) {
        // Scan-then-land upgrades the badge from scanned to LANDED.
        if (prev.method === "orbit" && args.method === "landed") {
          await db
            .update(schema.discoveries)
            .set({ method: "landed" })
            .where(eq(schema.discoveries.bodyId, args.bodyId));
          ctx.invalidateQueries();
        }
        return { ok: true as const, alreadyLogged: true };
      }
      await db.insert(schema.discoveries).values({
        bodyId: args.bodyId,
        method: args.method,
      });
      ctx.invalidateQueries();
      return { ok: true as const, alreadyLogged: false };
    },
  }),

  resetLog: defineAction({
    description:
      "Clears the player's whole System: Sol discovery log so they can start a fresh voyage.",
    request: z.object({}),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.discoveries);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),
} satisfies ActionsModule;
