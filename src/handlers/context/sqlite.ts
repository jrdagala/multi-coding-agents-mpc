import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { eq, and, sql } from "drizzle-orm";
import { type SqliteDb } from "../../db/index.js";
import * as sqliteSchema from "../../db/schema-sqlite.js";
import { safeJsonParse, serialize } from "../../utils.js";

export function registerContextHandlers(server: McpServer, db: SqliteDb): void {
  // ---------------------------------------------------------------------------
  // Tool: get_context
  // ---------------------------------------------------------------------------

  server.tool(
    "get_context",
    "Returns project context. Each key includes a 'version' field — pass it back in set_context() calls to prevent conflicts.",
    {
      project_id: z.string(),
      key:        z.string().optional(),
    },
    async ({ project_id, key }) => {
      try {
        let rows: Array<typeof sqliteSchema.projectContext.$inferSelect>;
        if (key) {
          const row = await db.query.projectContext.findFirst({
            where: and(
              eq(sqliteSchema.projectContext.project_id, project_id),
              eq(sqliteSchema.projectContext.key, key)
            ),
          });
          rows = row ? [row] : [];
        } else {
          rows = await db.query.projectContext.findMany({
            where: eq(sqliteSchema.projectContext.project_id, project_id),
          });
        }

        const result = rows.map((r) => ({
          key:        r.key,
          value:      safeJsonParse(r.value),
          version:    r.version,
          updated_by: r.updated_by,
          updated_at: r.updated_at,
        }));

        return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
      } catch (err) {
        console.error("get_context failed:", err);
        return { content: [{ type: "text" as const, text: `Error: ${String(err)}` }] };
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Tool: set_context
  // ---------------------------------------------------------------------------

  server.tool(
    "set_context",
    "Write or update a project context key. Pass 'expected_version' from your last get_context() to prevent conflicting overwrites.",
    {
      project_id:       z.string(),
      key:              z.string(),
      value:            z.union([z.string(), z.record(z.unknown()), z.array(z.unknown())]),
      agent:            z.string(),
      expected_version: z.number().optional(),
    },
    async (args) => {
      try {
        const serialized = serialize(args.value);

        const existing = await db.query.projectContext.findFirst({
          where: and(
            eq(sqliteSchema.projectContext.project_id, args.project_id),
            eq(sqliteSchema.projectContext.key, args.key)
          ),
        });

        if (args.expected_version !== undefined && existing) {
          if (existing.version !== args.expected_version) {
            return {
              content: [{
                type: "text" as const,
                text: JSON.stringify({
                  error:           "version_conflict",
                  message:         `Context key '${args.key}' was updated by another agent since you last read it.`,
                  current_version: existing.version,
                  your_version:    args.expected_version,
                  updated_by:      existing.updated_by,
                  hint:            "Call get_context() to get the latest value and version, then retry set_context().",
                }),
              }],
            };
          }
        }

        if (existing) {
          await db.insert(sqliteSchema.contextHistory).values({
            project_id: existing.project_id,
            key:        existing.key,
            old_value:  existing.value,
            updated_by: existing.updated_by,
          });
        }

        await db
          .insert(sqliteSchema.projectContext)
          .values({
            project_id: args.project_id,
            key:        args.key,
            value:      serialized,
            updated_by: args.agent,
            version:    1,
          })
          .onConflictDoUpdate({
            target: [sqliteSchema.projectContext.project_id, sqliteSchema.projectContext.key],
            set: {
              value:      serialized,
              updated_by: args.agent,
              updated_at: sql`CURRENT_TIMESTAMP`,
              version:    sql`${sqliteSchema.projectContext.version} + 1`,
            },
          });

        const newVersion = (existing?.version ?? 0) + 1;
        return { content: [{ type: "text" as const, text: `Context '${args.key}' saved in '${args.project_id}' (version ${newVersion}).` }] };
      } catch (err) {
        console.error("set_context failed:", err);
        return { content: [{ type: "text" as const, text: `Error: ${String(err)}` }] };
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Tool: append_decision
  // ---------------------------------------------------------------------------

  server.tool(
    "append_decision",
    "Pushes a new decision entry onto the decisions JSON array for a project. Last-write-wins — no version check needed.",
    {
      project_id: z.string(),
      decision:   z.string(),
      rationale:  z.string(),
      agent:      z.string(),
    },
    async (args) => {
      try {
        const key = "decisions";

        const existing = await db.query.projectContext.findFirst({
          where: and(
            eq(sqliteSchema.projectContext.project_id, args.project_id),
            eq(sqliteSchema.projectContext.key, key)
          ),
        });

        const current: Array<{ decision: string; rationale: string; agent: string; date: string }> =
          existing ? (safeJsonParse(existing.value) as typeof current) : [];

        current.push({
          decision:  args.decision,
          rationale: args.rationale,
          agent:     args.agent,
          date:      new Date().toISOString(),
        });

        if (existing) {
          await db.insert(sqliteSchema.contextHistory).values({
            project_id: existing.project_id,
            key:        existing.key,
            old_value:  existing.value,
            updated_by: existing.updated_by,
          });
        }

        await db
          .insert(sqliteSchema.projectContext)
          .values({
            project_id: args.project_id,
            key,
            value:      JSON.stringify(current),
            updated_by: args.agent,
            version:    1,
          })
          .onConflictDoUpdate({
            target: [sqliteSchema.projectContext.project_id, sqliteSchema.projectContext.key],
            set: {
              value:      JSON.stringify(current),
              updated_by: args.agent,
              updated_at: sql`CURRENT_TIMESTAMP`,
              version:    sql`${sqliteSchema.projectContext.version} + 1`,
            },
          });

        return { content: [{ type: "text" as const, text: `Decision appended to '${args.project_id}'.` }] };
      } catch (err) {
        console.error("append_decision failed:", err);
        return { content: [{ type: "text" as const, text: `Error: ${String(err)}` }] };
      }
    }
  );
}
