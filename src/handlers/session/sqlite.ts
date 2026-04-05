import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { eq, desc } from "drizzle-orm";
import { type SqliteDb } from "../../db/index.js";
import * as sqliteSchema from "../../db/schema-sqlite.js";
import { safeJsonParse } from "../../utils.js";

export function registerSessionHandlers(server: McpServer, db: SqliteDb): void {
  server.tool(
    "init_session",
    "ALWAYS call this first at the start of every session. Returns full project context, open tasks, and session instructions.",
    {
      project_id: z.string(),
      agent:      z.string(),
    },
    async ({ project_id, agent }) => {
      try {
        const project = await db.query.projects.findFirst({
          where: eq(sqliteSchema.projects.project_id, project_id),
        });

        if (!project) {
          return {
            content: [{
              type: "text" as const,
              text: JSON.stringify({
                error: "project_not_found",
                hint:  `No project with id '${project_id}'. Call list_projects() to see available projects, or register_project() to create it.`,
              }),
            }],
          };
        }

        const ctxRows = await db.query.projectContext.findMany({
          where: eq(sqliteSchema.projectContext.project_id, project_id),
        });

        const context = Object.fromEntries(
          ctxRows.map((r) => [
            r.key,
            { value: safeJsonParse(r.value), version: r.version, updated_by: r.updated_by },
          ])
        );

        const taskRows = await db.query.handoffs.findMany({
          where:   eq(sqliteSchema.handoffs.project_id, project_id),
          orderBy: desc(sqliteSchema.handoffs.updated_at),
          limit:   10,
        });

        const open_tasks = taskRows.map((t) => ({
          task_id:    t.task_id,
          agent:      t.agent,
          phase:      t.phase,
          updated_at: t.updated_at,
          next_steps: t.next_steps,
        }));

        const payload = {
          project,
          context,
          open_tasks,
          session_instructions: [
            "Read the full 'context' above before touching any files or writing any code.",
            "If an open task matches your assignment, call load_state({ project_id, task_id }) to get full details before starting.",
            "Call save_state() when your context window reaches ~70% or when finishing a phase.",
            "Call append_decision() for any architectural choice you make during this session.",
            "Call set_context() with the correct 'version' number from your last get_context() when updating any shared context key.",
            "NEVER write to stdout — use console.error() for all logging in this server.",
            `You are: ${agent}. Only modify files listed under your ownership in context.ownership.`,
          ],
        };

        return { content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }] };
      } catch (err) {
        console.error("init_session failed:", err);
        return { content: [{ type: "text" as const, text: `Error: ${String(err)}` }] };
      }
    }
  );
}
