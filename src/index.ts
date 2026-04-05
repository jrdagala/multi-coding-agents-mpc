import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createDb, initSqliteTables, type SqliteDb } from "./db/index.js";
import { createHandlers } from "./handlers/index.js";

// ---------------------------------------------------------------------------
// Database initialisation
// ---------------------------------------------------------------------------

const { db, engine } = createDb();

if (engine === "sqlite") {
  initSqliteTables(db as SqliteDb);
}

// ---------------------------------------------------------------------------
// MCP Server setup
// ---------------------------------------------------------------------------

const server = new McpServer({
  name: "multi-coding-agents-mcp",
  version: "0.1.0",
});

// ---------------------------------------------------------------------------
// Register all tool handlers (engine selection happens inside createHandlers)
// ---------------------------------------------------------------------------

createHandlers(server, engine, db);

// ---------------------------------------------------------------------------
// Start transport
// ---------------------------------------------------------------------------

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(`multi-coding-agents-mcp started (engine: ${engine})`);
