import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { eq, and, desc, sql } from "drizzle-orm";
import { type PgDb } from "../../db/index.js";
import * as pgSchema from "../../db/schema-pg.js";
import { safeJsonParse } from "../../utils.js";

export function registerHandoffHandlers(server: McpServer, db: PgDb): void {
  // ---------------------------------------------------------------------------
  // Tool: save_state
  // ---------------------------------------------------------------------------

  server.tool(
    "save_state",
    "Upserts a handoff record for a task. Call at ~70% context or when finishing a phase.",
    {
      project_id: z.string(),
      task_id:    z.string(),
      agent:      z.string(),
      phase:      z.string(),
      completed:  z.array(z.string()),
      pending:    z.array(z.string()),
      decisions:  z.array(z.string()).optional(),
      files:      z.array(z.string()).optional(),
      blockers:   z.string().optional(),
      next_steps: z.string().optional(),
      git_sha:    z.string().optional(),
    },
    async (args) => {
      try {
        await db
          .insert(pgSchema.handoffs)
          .values({
            task_id:    args.task_id,
            project_id: args.project_id,
            agent:      args.agent,
            phase:      args.phase,
            completed:  args.completed,
            pending:    args.pending,
            decisions:  args.decisions ?? [],
            files:      args.files ?? [],
            blockers:   args.blockers ?? null,
            next_steps: args.next_steps ?? null,
            git_sha:    args.git_sha ?? null,
          })
          .onConflictDoUpdate({
            target: [pgSchema.handoffs.task_id, pgSchema.handoffs.project_id],
            set: {
              agent:      args.agent,
              phase:      args.phase,
              completed:  args.completed,
              pending:    args.pending,
              decisions:  args.decisions ?? [],
              files:      args.files ?? [],
              blockers:   args.blockers ?? null,
              next_steps: args.next_steps ?? null,
              git_sha:    args.git_sha ?? null,
              updated_at: sql`now()`,
            },
          });

        return { content: [{ type: "text" as const, text: `State saved for task '${args.task_id}' in '${args.project_id}'.` }] };
      } catch (err) {
        console.error("save_state failed:", err);
        return { content: [{ type: "text" as const, text: `Error: ${String(err)}` }] };
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Tool: load_state
  // ---------------------------------------------------------------------------

  server.tool(
    "load_state",
    "Returns the full handoff record for a task.",
    {
      project_id: z.string(),
      task_id:    z.string(),
    },
    async ({ project_id, task_id }) => {
      try {
        const row = await db.query.handoffs.findFirst({
          where: and(
            eq(pgSchema.handoffs.task_id, task_id),
            eq(pgSchema.handoffs.project_id, project_id)
          ),
        });

        if (!row) {
          return { content: [{ type: "text" as const, text: JSON.stringify({ error: "not_found", task_id, project_id }) }] };
        }

        return { content: [{ type: "text" as const, text: JSON.stringify(row, null, 2) }] };
      } catch (err) {
        console.error("load_state failed:", err);
        return { content: [{ type: "text" as const, text: `Error: ${String(err)}` }] };
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Tool: list_tasks
  // ---------------------------------------------------------------------------

  server.tool(
    "list_tasks",
    "Returns all handoff records for a project, newest first.",
    {
      project_id: z.string(),
    },
    async ({ project_id }) => {
      try {
        const raw = await db.query.handoffs.findMany({
          where:   eq(pgSchema.handoffs.project_id, project_id),
          orderBy: desc(pgSchema.handoffs.updated_at),
        });

        const rows = raw.map((r) => ({
          task_id:    r.task_id,
          agent:      r.agent,
          phase:      r.phase,
          updated_at: r.updated_at,
          next_steps: r.next_steps,
          completed:  r.completed,
          pending:    r.pending,
        }));

        return { content: [{ type: "text" as const, text: JSON.stringify(rows, null, 2) }] };
      } catch (err) {
        console.error("list_tasks failed:", err);
        return { content: [{ type: "text" as const, text: `Error: ${String(err)}` }] };
      }
    }
  );
}
