import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { type SqliteDb } from "../../db/index.js";
import * as sqliteSchema from "../../db/schema-sqlite.js";

export function registerProjectHandlers(server: McpServer, db: SqliteDb): void {
  // ---------------------------------------------------------------------------
  // Tool: list_projects
  // ---------------------------------------------------------------------------

  server.tool(
    "list_projects",
    "Returns all registered projects.",
    {},
    async () => {
      try {
        const rows = await db.select().from(sqliteSchema.projects);
        return { content: [{ type: "text" as const, text: JSON.stringify(rows, null, 2) }] };
      } catch (err) {
        console.error("list_projects failed:", err);
        return { content: [{ type: "text" as const, text: `Error: ${String(err)}` }] };
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Tool: register_project
  // ---------------------------------------------------------------------------

  server.tool(
    "register_project",
    "Adds or updates a project entry.",
    {
      project_id:  z.string(),
      name:        z.string(),
      description: z.string().optional(),
      repo_path:   z.string().optional(),
    },
    async (args) => {
      try {
        await db
          .insert(sqliteSchema.projects)
          .values({
            project_id:  args.project_id,
            name:        args.name,
            description: args.description ?? null,
            repo_path:   args.repo_path ?? null,
          })
          .onConflictDoUpdate({
            target: sqliteSchema.projects.project_id,
            set: {
              name:        args.name,
              description: args.description ?? null,
              repo_path:   args.repo_path ?? null,
            },
          });
        return { content: [{ type: "text" as const, text: `Project '${args.project_id}' registered.` }] };
      } catch (err) {
        console.error("register_project failed:", err);
        return { content: [{ type: "text" as const, text: `Error: ${String(err)}` }] };
      }
    }
  );
}
