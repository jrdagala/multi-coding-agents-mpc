import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type SqliteDb, type PgDb } from "../db/index.js";

import { registerProjectHandlers as projectsSqlite } from "./projects/sqlite.js";
import { registerContextHandlers as contextSqlite }  from "./context/sqlite.js";
import { registerHandoffHandlers as handoffsSqlite } from "./handoffs/sqlite.js";
import { registerSessionHandlers as sessionSqlite }  from "./session/sqlite.js";

import { registerProjectHandlers as projectsPg }   from "./projects/pg.js";
import { registerContextHandlers as contextPg }    from "./context/pg.js";
import { registerHandoffHandlers as handoffsPg }   from "./handoffs/pg.js";
import { registerSessionHandlers as sessionPg }    from "./session/pg.js";

/**
 * The single location in the codebase that branches on `engine`.
 * Selects the correct per-engine handler implementations and registers all tools.
 */
export function createHandlers(
  server: McpServer,
  engine: "sqlite" | "postgres",
  db: SqliteDb | PgDb
): void {
  if (engine === "postgres") {
    const pgDb = db as PgDb;
    projectsPg(server, pgDb);
    contextPg(server, pgDb);
    handoffsPg(server, pgDb);
    sessionPg(server, pgDb);
  } else {
    const sqDb = db as SqliteDb;
    projectsSqlite(server, sqDb);
    contextSqlite(server, sqDb);
    handoffsSqlite(server, sqDb);
    sessionSqlite(server, sqDb);
  }
}
