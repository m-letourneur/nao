# MCP Backend Integration Design

## Executive Summary

This document outlines the design for integrating the Model Context Protocol (MCP) directly into Nao's Fastify backend, eliminating the need for a separate `mcp-server` process. The goal is to make the Nao backend both an MCP client (consuming external MCP servers) and an MCP server (exposing Nao's capabilities via MCP).

**Key Benefits:**

- Simplified deployment (one process instead of two)
- Direct access to backend services (no HTTP round-trip)
- Reduced latency for tool execution
- Easier debugging and maintenance
- Better resource utilization

---

## Current Architecture

### Existing Components

```
┌─────────────────────────────────────────────────────────────┐
│                       Claude Desktop / Agor                  │
│                    (MCP Client via stdio)                    │
└──────────────────────────┬──────────────────────────────────┘
                           │ stdio
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                    mcp-server (separate process)             │
│  - @modelcontextprotocol/sdk                                │
│  - StdioServerTransport                                     │
│  - Tools: nao_query                                         │
└──────────────────────────┬──────────────────────────────────┘
                           │ HTTP (localhost:5005)
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                  Nao Backend (Fastify + tRPC)                │
│  - Agent routes (/api/agent)                                │
│  - tRPC routes (/api/trpc)                                  │
│  - MCP Service (mcporter - consumes external MCP servers)   │
│  - Native tools: execute_sql, grep, read, etc.             │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
                    ┌──────────────┐
                    │   Databases  │
                    └──────────────┘
```

### Pain Points

1. **Two Processes:** Requires running both `mcp-server` and `backend` separately
2. **HTTP Overhead:** MCP server calls backend via HTTP, adding latency
3. **Deployment Complexity:** Two services to deploy, monitor, and maintain
4. **Development Friction:** Changes require rebuilding/restarting both processes
5. **Resource Duplication:** Two Node.js processes for one application

---

## Proposed Architecture

### Option A: Integrated MCP Server (Recommended)

Embed MCP server capabilities directly into the Fastify backend process.

```
┌─────────────────────────────────────────────────────────────┐
│                   Claude Desktop / Agor                      │
│                  (MCP Client via stdio)                      │
└───────────────┬──────────────────────────┬──────────────────┘
                │ stdio                    │ HTTP/SSE
                ▼                          ▼
┌─────────────────────────────────────────────────────────────┐
│              Nao Backend (Fastify + tRPC + MCP)              │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐ │
│  │              MCP Server Layer                          │ │
│  │  - @modelcontextprotocol/sdk                          │ │
│  │  - StdioServerTransport (child process mode)          │ │
│  │  - HttpServerTransport (web clients)                  │ │
│  └────────────────┬───────────────────────────────────────┘ │
│                   │ Direct function calls                   │
│  ┌────────────────▼───────────────────────────────────────┐ │
│  │              MCP Tool Adapter                          │ │
│  │  Wraps backend services as MCP tools                  │ │
│  └────────────────┬───────────────────────────────────────┘ │
│                   │                                         │
│  ┌────────────────▼───────────────────────────────────────┐ │
│  │           Backend Services & tRPC Routes               │ │
│  │  - Agent Service                                      │ │
│  │  - MCP Service (mcporter for external servers)        │ │
│  │  - Database Service                                   │ │
│  │  - Tools: execute_sql, grep, read, etc.              │ │
│  └────────────────────────────────────────────────────────┘ │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
                    ┌──────────────┐
                    │   Databases  │
                    └──────────────┘
```

### Option B: Hybrid Approach

Keep separate MCP server process but share code via internal library.

```
┌─────────────────────────┐
│  Claude Desktop / Agor  │
└───────────┬─────────────┘
            │ stdio
            ▼
┌─────────────────────────┐         ┌─────────────────────────┐
│   mcp-server-wrapper    │         │     Nao Backend         │
│  (thin stdio adapter)   │────────▶│  (Fastify + tRPC)       │
│  - Forwards to backend  │  IPC    │  - Shared MCP logic     │
└─────────────────────────┘         └─────────────────────────┘
```

**Verdict:** Option A is preferred for simplicity and direct integration.

---

## Transport Strategy

### Challenge: Can Fastify Serve Both HTTP and stdio?

**Answer: Yes, with architectural considerations.**

Fastify itself runs on HTTP, but we can:

1. **Run MCP server in a child process** spawned by the main Fastify process
2. **Use a dedicated stdio endpoint** that communicates via IPC with the main server
3. **Support HTTP/SSE transport** directly via Fastify routes

### Recommended Approach: Dual Transport Support

#### 1. stdio Transport (for Claude Desktop, Agor, local clients)

**Implementation:**

- Spawn a child worker process from Fastify on startup
- Worker runs MCP server with `StdioServerTransport`
- Parent-child communication via Node.js IPC
- Worker calls backend services via direct imports (not HTTP)

```typescript
// apps/backend/src/mcp-server/worker.ts
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { mcpTools } from './tools.js';

const server = new Server({ name: 'nao', version: '1.0.0' }, { capabilities: { tools: {} } });

// Register tools
server.setRequestHandler(ListToolsRequestSchema, async () => ({
	tools: mcpTools.list(),
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
	return mcpTools.execute(request.params.name, request.params.arguments);
});

// Connect stdio transport
const transport = new StdioServerTransport();
await server.connect(transport);
```

**Lifecycle:**

- Fastify starts → spawns MCP worker
- Worker listens on stdio (inherited from parent)
- Fastify shutdown → gracefully stops worker

#### 2. HTTP/SSE Transport (for web clients, remote access)

**Implementation:**

- Add Fastify route `/api/mcp` for HTTP transport
- Use `@modelcontextprotocol/sdk` HTTP transport adapter
- Same MCP tools as stdio, different transport layer

```typescript
// apps/backend/src/routes/mcp.ts
import { createMcpHttpHandler } from '../mcp-server/http-handler';

export const mcpHttpRoutes = async (app: App) => {
	// SSE endpoint for MCP over HTTP
	app.post('/api/mcp/message', async (request, reply) => {
		const handler = createMcpHttpHandler();
		return handler.handle(request, reply);
	});

	// Health check
	app.get('/api/mcp/health', async () => ({ status: 'ok' }));
};
```

### Transport Comparison

| Transport    | Use Case                        | Pros                             | Cons                          |
| ------------ | ------------------------------- | -------------------------------- | ----------------------------- |
| **stdio**    | Claude Desktop, Agor, local CLI | Fast, secure, no network         | Process management complexity |
| **HTTP/SSE** | Web clients, remote access      | Standard HTTP, firewall-friendly | Requires auth, slower         |
| **Both**     | Maximum compatibility           | Best of both worlds              | More code to maintain         |

**Recommendation:** Start with stdio only, add HTTP/SSE later if needed.

---

## Tool Mapping: tRPC → MCP Tools

### Native Tools to Expose

Map Nao's existing agent tools to MCP tools:

| Nao Tool      | MCP Tool Name      | Description            | Input                                         | Output                             |
| ------------- | ------------------ | ---------------------- | --------------------------------------------- | ---------------------------------- |
| `execute_sql` | `nao_execute_sql`  | Run SQL query          | `{ sql_query: string, database_id?: string }` | `{ columns, data, id }`            |
| `list`        | `nao_list_files`   | List project files     | `{ path: string, recursive?: bool }`          | `{ files: string[] }`              |
| `read`        | `nao_read_file`    | Read file contents     | `{ file_path: string }`                       | `{ content: string }`              |
| `grep`        | `nao_search_code`  | Search code            | `{ pattern: string, path?: string }`          | `{ matches: Match[] }`             |
| `search`      | `nao_web_search`   | Web search             | `{ query: string }`                           | `{ results: Result[] }`            |
| `story`       | `nao_create_story` | Save analysis          | `{ title: string, content: string }`          | `{ story_id: string }`             |
| Agent route   | `nao_query`        | Natural language query | `{ query: string, project?: string }`         | `{ answer, sql?, results?, viz? }` |

### Higher-Level Tools

Beyond native tools, expose composite capabilities:

| MCP Tool             | Description                | Implementation                                              |
| -------------------- | -------------------------- | ----------------------------------------------------------- |
| `nao_query`          | Natural language analytics | Calls agent route → streams response → returns final answer |
| `nao_list_databases` | List available databases   | Reads project config via `projectQueries`                   |
| `nao_get_schema`     | Get database schema        | Calls FastAPI `/get_schema` endpoint                        |
| `nao_list_tables`    | List tables in database    | Calls database service                                      |

### Tool Adapter Architecture

```typescript
// apps/backend/src/mcp-server/tools/adapter.ts
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { tools as nativeTools } from '../../agents/tools/index.js';
import * as projectQueries from '../../queries/project.queries.js';

export class McpToolAdapter {
	// Convert native tool to MCP tool definition
	static toMcpTool(name: string, nativeTool: any): Tool {
		return {
			name: `nao_${name}`,
			description: nativeTool.description,
			inputSchema: convertToJsonSchema(nativeTool.inputSchema),
		};
	}

	// Execute tool with context
	static async execute(toolName: string, args: Record<string, any>, context: ToolContext): Promise<any> {
		const tool = nativeTools[toolName];
		if (!tool) throw new Error(`Tool not found: ${toolName}`);

		return tool.execute(args, context);
	}
}
```

### Context Management

MCP tools need access to backend services and user context:

```typescript
interface ToolContext {
	projectId: string;
	userId: string;
	projectFolder: string;
	agentSettings: AgentSettings | null;
	queryResults: Map<string, QueryResult>;
	// ... other context
}

// Create context from MCP request
async function createToolContext(projectId: string): Promise<ToolContext> {
	const project = await projectQueries.retrieveProjectById(projectId);
	const settings = await agentSettingsQueries.get(projectId);

	return {
		projectId,
		userId: project.userId,
		projectFolder: project.path || '',
		agentSettings: settings,
		queryResults: new Map(),
	};
}
```

---

## Agor Integration

### Discovery & Connection

**Agor needs to:**

1. Discover available Nao MCP servers
2. Connect to them (stdio or HTTP)
3. Pass session context (project ID, user ID)

### Approach 1: stdio with Environment Variables

**Claude Code Config (~/.config/claude/mcp_settings.json):**

```json
{
	"mcpServers": {
		"nao": {
			"command": "nao",
			"args": ["mcp-server", "--project", "/path/to/project"],
			"env": {
				"NAO_PROJECT_ID": "abc123",
				"NAO_USER_ID": "user456"
			}
		}
	}
}
```

**Nao CLI adds subcommand:**

```bash
nao mcp-server --project /path/to/project
```

This spawns the MCP worker from the backend, passing context.

### Approach 2: HTTP with Agor MCP Tools

Agor could provide MCP tools to discover and connect to Nao instances:

```typescript
// Via Agor MCP server
mcp__agor__nao_connect({
	projectId: 'abc123',
	backendUrl: 'http://localhost:5005',
});
```

Returns MCP server connection info that Agor can register dynamically.

### Approach 3: Auto-Discovery via Agor Environment

**When Agor starts a Nao session:**

1. Agor reads project's `agent/mcps/mcp.json`
2. Checks for `"nao-backend"` entry
3. If found, connects to backend's MCP endpoint
4. Passes session context via MCP connection metadata

```json
{
	"mcpServers": {
		"nao-backend": {
			"type": "http",
			"url": "http://localhost:5005/api/mcp",
			"env": {
				"AGOR_SESSION_ID": "${AGOR_SESSION_ID}",
				"AGOR_PROJECT_ID": "${AGOR_PROJECT_ID}"
			}
		}
	}
}
```

**Recommendation:** Approach 1 for local, Approach 3 for Agor sessions.

---

## Implementation Phases

### Phase 1: Foundation (Week 1)

**Goal:** Basic MCP server running alongside Fastify.

Tasks:

- [ ] Add `@modelcontextprotocol/sdk` to backend dependencies
- [ ] Create `apps/backend/src/mcp-server/` directory structure
- [ ] Implement basic MCP server worker with stdio transport
- [ ] Add worker lifecycle management to `app.ts`
- [ ] Test with `npx @modelcontextprotocol/inspector` tool

**Deliverables:**

- MCP server starts with backend
- Can list empty tools
- Responds to basic MCP protocol requests

### Phase 2: Tool Adapters (Week 2)

**Goal:** Expose native Nao tools via MCP.

Tasks:

- [ ] Create tool adapter layer (`McpToolAdapter`)
- [ ] Map native tools to MCP tools (execute_sql, list, read, grep)
- [ ] Implement context management for tools
- [ ] Handle tool execution with proper error handling
- [ ] Add tool response formatting

**Deliverables:**

- `nao_execute_sql` works via MCP
- `nao_list_files`, `nao_read_file` functional
- Tools receive proper context (project, user)

### Phase 3: High-Level Tools (Week 3)

**Goal:** Expose agent query capabilities.

Tasks:

- [ ] Implement `nao_query` tool (natural language analytics)
- [ ] Implement `nao_list_databases` tool
- [ ] Implement `nao_get_schema` tool
- [ ] Handle streaming responses from agent
- [ ] Add result formatting (text, SQL, visualizations)

**Deliverables:**

- Full analytics workflow via MCP
- Can ask questions and get SQL + results
- Schema introspection working

### Phase 4: CLI Integration (Week 4)

**Goal:** Enable Agor/Claude Desktop to use Nao MCP server.

Tasks:

- [ ] Add `nao mcp-server` CLI subcommand
- [ ] Generate MCP config during `nao init`
- [ ] Update Claude Desktop config automatically
- [ ] Test end-to-end with Claude Desktop
- [ ] Document usage in README

**Deliverables:**

- `nao mcp-server` command works
- Claude Desktop can connect to Nao
- E2E test: ask question in Claude → Nao answers

### Phase 5: HTTP Transport (Optional, Week 5)

**Goal:** Support web clients and remote access.

Tasks:

- [ ] Implement HTTP/SSE transport handler
- [ ] Add `/api/mcp` routes to Fastify
- [ ] Implement authentication for HTTP transport
- [ ] Add CORS and security headers
- [ ] Test with web-based MCP client

**Deliverables:**

- HTTP MCP endpoint available
- Web clients can connect
- Authenticated access working

### Phase 6: Deprecate Separate MCP Server (Week 6)

**Goal:** Remove `mcp-server/` directory, update docs.

Tasks:

- [ ] Migrate any remaining functionality
- [ ] Update all documentation
- [ ] Archive `mcp-server` branch
- [ ] Remove from build scripts
- [ ] Update deployment guides

**Deliverables:**

- Single process deployment
- Clean codebase
- Updated documentation

---

## Architecture Decisions

### Decision 1: Worker Process vs In-Process

**Options:**

1. Run MCP server in a child worker process
2. Run MCP server in the same process as Fastify

**Decision:** **Worker Process** (Option 1)

**Rationale:**

- stdio transport requires dedicated stdin/stdout
- Fastify already uses stdout for logs
- Worker isolation prevents conflicts
- Easier to restart MCP server independently
- Matches existing patterns (e.g., FastAPI subprocess)

**Implementation:**

```typescript
// apps/backend/src/mcp-server/manager.ts
import { fork } from 'child_process';

export class McpServerManager {
	private worker: ChildProcess | null = null;

	async start() {
		this.worker = fork('./mcp-server/worker.js', [], {
			stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
		});

		// Handle IPC messages
		this.worker.on('message', this.handleMessage);
	}

	async stop() {
		this.worker?.kill();
	}
}
```

### Decision 2: Tool Context Passing

**Options:**

1. Pass context via IPC on every tool call
2. Initialize context once per connection
3. Embed context in tool arguments

**Decision:** **Initialize context once per connection** (Option 2)

**Rationale:**

- Reduces overhead (context lookup is expensive)
- MCP connections are typically long-lived
- Project/user context rarely changes during session
- Can refresh context on explicit request

**Implementation:**

```typescript
// On MCP connection initialize
const projectId = process.env.NAO_PROJECT_ID;
const context = await createToolContext(projectId);

// Store in memory
contextCache.set(connectionId, context);

// Use for all tool executions
const ctx = contextCache.get(connectionId);
await tool.execute(args, ctx);
```

### Decision 3: Separate Route or Dedicated Process?

**Options:**

1. MCP as a Fastify route (`/api/mcp`)
2. MCP as a dedicated stdio process

**Decision:** **Both** (stdio for local, HTTP for remote)

**Rationale:**

- stdio is ideal for Claude Desktop, Agor local sessions
- HTTP is needed for web clients, remote Agor
- Supporting both maximizes compatibility
- Can share tool adapter implementation

### Decision 4: Tool Naming Convention

**Options:**

1. Keep native names (`execute_sql`)
2. Prefix with `nao_` (`nao_execute_sql`)
3. Namespace (`nao.execute_sql`)

**Decision:** **Prefix with `nao_`** (Option 2)

**Rationale:**

- Distinguishes Nao tools from other MCP servers
- Valid MCP tool names (no dots/namespaces in spec)
- Consistent with existing patterns (e.g., `metabase_get_collections`)
- Easy to filter/identify in tool lists

---

## Pros/Cons Analysis

### Integrated MCP Server (Proposed)

**Pros:**

- ✅ Single process deployment (simpler)
- ✅ No HTTP overhead for tool calls (faster)
- ✅ Direct access to backend services (no API layer)
- ✅ Easier debugging (one codebase, one process)
- ✅ Better resource utilization (shared memory)
- ✅ Simplified configuration (one config file)
- ✅ Faster development iteration (one rebuild)

**Cons:**

- ❌ Increased complexity in Fastify app startup
- ❌ Worker process management required
- ❌ stdio transport requires child process
- ❌ Testing requires more setup

### Separate MCP Server (Current)

**Pros:**

- ✅ Clear separation of concerns
- ✅ Independent scaling
- ✅ Simple stdio handling
- ✅ Easy to test in isolation

**Cons:**

- ❌ Two processes to manage
- ❌ HTTP round-trip overhead (10-50ms per call)
- ❌ Two codebases to maintain
- ❌ Duplicate configuration
- ❌ More complex deployment
- ❌ Higher resource usage (2x Node.js processes)
- ❌ Code duplication (types, utilities, etc.)

---

## Security Considerations

### Authentication

**stdio Transport:**

- Process-level isolation (launched by user)
- No network exposure
- Inherits user permissions
- Secure by default

**HTTP Transport:**

- Requires authentication (API key or session token)
- CORS configuration for web clients
- Rate limiting per user/IP
- HTTPS in production

**Recommendation:**

```typescript
// Validate auth token in HTTP transport
app.post('/api/mcp', async (request, reply) => {
	const token = request.headers.authorization;
	const user = await validateToken(token);
	if (!user) return reply.code(401).send({ error: 'Unauthorized' });

	// Process MCP request with user context
});
```

### Authorization

Tools must check user permissions:

```typescript
// In tool adapter
async function executeTool(toolName: string, args: any, context: ToolContext) {
	// Check user has access to project
	const canAccess = await checkProjectAccess(context.userId, context.projectId);
	if (!canAccess) throw new Error('Unauthorized');

	// Check tool-specific permissions
	if (toolName === 'nao_execute_sql' && !context.agentSettings?.sql?.enabled) {
		throw new Error('SQL execution disabled for this project');
	}

	// Execute tool
	return tools[toolName].execute(args, context);
}
```

### Input Validation

Use Zod schemas to validate tool inputs:

```typescript
import { z } from 'zod';

const NaoQueryInputSchema = z.object({
	query: z.string().min(1).max(5000),
	project: z.string().optional(),
	database: z.string().optional(),
});

// Validate before execution
const input = NaoQueryInputSchema.parse(args);
```

---

## Testing Strategy

### Unit Tests

Test tool adapters in isolation:

```typescript
describe('McpToolAdapter', () => {
	it('converts native tool to MCP tool', () => {
		const mcpTool = McpToolAdapter.toMcpTool('execute_sql', nativeTools.execute_sql);
		expect(mcpTool.name).toBe('nao_execute_sql');
		expect(mcpTool.inputSchema).toBeDefined();
	});

	it('executes tool with context', async () => {
		const result = await McpToolAdapter.execute('execute_sql', { sql_query: 'SELECT 1' }, mockContext);
		expect(result).toHaveProperty('data');
	});
});
```

### Integration Tests

Test MCP server with SDK inspector:

```typescript
import { Client } from '@modelcontextprotocol/sdk/client/index.js';

describe('MCP Server Integration', () => {
	it('lists tools', async () => {
		const client = new Client({ name: 'test-client', version: '1.0' });
		const tools = await client.request({ method: 'tools/list' });
		expect(tools.tools).toContainEqual(expect.objectContaining({ name: 'nao_query' }));
	});

	it('executes nao_query tool', async () => {
		const result = await client.request({
			method: 'tools/call',
			params: {
				name: 'nao_query',
				arguments: { query: 'Show me sales' },
			},
		});
		expect(result.content[0].text).toContain('answer');
	});
});
```

### E2E Tests

Test with real Claude Desktop connection:

```bash
# Start backend
npm run dev:backend

# Connect with inspector
npx @modelcontextprotocol/inspector nao mcp-server --project ./example

# Verify tools appear
# Manually test queries
```

---

## Migration Path

### For Users

**Before (separate mcp-server):**

```bash
# Terminal 1: Start backend
nao chat

# Terminal 2: Build MCP server
cd mcp-server && npm run build

# Terminal 3: Configure Claude Desktop
# Edit ~/.config/claude/mcp_settings.json
```

**After (integrated):**

```bash
# Single command
nao chat

# OR for MCP-only mode
nao mcp-server --project .
```

Claude Desktop config becomes simpler:

```json
{
	"mcpServers": {
		"nao": {
			"command": "nao",
			"args": ["mcp-server"]
		}
	}
}
```

### For Developers

1. **Remove `mcp-server/` directory**
2. **Update imports:**

    ```typescript
    // Before
    import { executeNaoQuery } from '../mcp-server/tools/nao-query';

    // After
    import { executeNaoQuery } from '../backend/src/mcp-server/tools/nao-query';
    ```

3. **Update tests** to use new paths
4. **Update documentation** to reflect single-process architecture

---

## Open Questions

### 1. How to handle MCP server lifecycle when Fastify restarts?

**Options:**

- A) Restart MCP worker on every Fastify restart
- B) Keep MCP worker alive across Fastify restarts
- C) Make MCP server optional (starts only if needed)

**Recommendation:** Option A (restart with Fastify) for simplicity.

### 2. Should we support both stdio and HTTP simultaneously?

**Options:**

- A) Only stdio (simplest)
- B) Only HTTP (most flexible)
- C) Both (maximum compatibility)

**Recommendation:** Start with stdio (A), add HTTP later if needed (C).

### 3. How to expose MCP server via Agor?

**Options:**

- A) Agor discovers Nao instances and registers them
- B) Nao registers itself with Agor on startup
- C) Manual configuration by user

**Recommendation:** Option A (Agor discovers) via project config file.

### 4. Should tools be project-scoped or user-scoped?

**Options:**

- A) Tools require project context (current approach)
- B) Some tools are user-level (list projects, switch project)
- C) Support both modes

**Recommendation:** Option C (support both) for flexibility.

---

## Recommended Next Steps

1. **Review this design** with team/stakeholders
2. **Create implementation ticket** for Phase 1
3. **Set up development environment** with MCP inspector
4. **Prototype basic MCP worker** with one tool
5. **Validate approach** with end-to-end test
6. **Proceed to full implementation** following phases

---

## References

- [Model Context Protocol Specification](https://github.com/modelcontextprotocol/specification)
- [MCP SDK Documentation](https://github.com/modelcontextprotocol/sdk)
- [MCPorter Library](https://github.com/tmm1/mcporter)
- [Nao Architecture Docs](./CLAUDE.md)
- [Existing MCP Server Implementation](https://github.com/nao/tree/mcp-server/mcp-server)

---

## Appendix: Example Code Snippets

### A. MCP Server Worker

```typescript
// apps/backend/src/mcp-server/worker.ts
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { mcpToolRegistry } from './tools/registry.js';
import { createToolContext } from './context.js';

const projectId = process.env.NAO_PROJECT_ID;
if (!projectId) {
	throw new Error('NAO_PROJECT_ID environment variable required');
}

const server = new Server({ name: 'nao', version: '1.0.0' }, { capabilities: { tools: {} } });

// Initialize context once
const context = await createToolContext(projectId);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
	tools: mcpToolRegistry.list(),
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
	try {
		const result = await mcpToolRegistry.execute(request.params.name, request.params.arguments, context);
		return {
			content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
		};
	} catch (error) {
		return {
			content: [
				{
					type: 'text',
					text: JSON.stringify({
						error: error instanceof Error ? error.message : 'Unknown error',
					}),
				},
			],
			isError: true,
		};
	}
});

const transport = new StdioServerTransport();
await server.connect(transport);
```

### B. Tool Registry

```typescript
// apps/backend/src/mcp-server/tools/registry.ts
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { tools as nativeTools } from '../../agents/tools/index.js';
import { naoQueryTool } from './nao-query.js';
import { listDatabasesTool } from './list-databases.js';

export class McpToolRegistry {
	private tools: Map<string, ToolDefinition> = new Map();

	constructor() {
		// Register native tools
		this.register('execute_sql', {
			definition: {
				name: 'nao_execute_sql',
				description: nativeTools.execute_sql.description,
				inputSchema: toJsonSchema(nativeTools.execute_sql.inputSchema),
			},
			execute: (args, ctx) => nativeTools.execute_sql.execute(args, ctx),
		});

		// Register high-level tools
		this.register('query', naoQueryTool);
		this.register('list_databases', listDatabasesTool);
	}

	register(name: string, tool: ToolDefinition) {
		this.tools.set(name, tool);
	}

	list(): Tool[] {
		return Array.from(this.tools.values()).map((t) => t.definition);
	}

	async execute(name: string, args: any, context: ToolContext): Promise<any> {
		const tool = this.tools.get(name.replace('nao_', ''));
		if (!tool) throw new Error(`Tool not found: ${name}`);
		return tool.execute(args, context);
	}
}

export const mcpToolRegistry = new McpToolRegistry();
```

### C. Manager in Fastify

```typescript
// apps/backend/src/mcp-server/manager.ts
import { fork, type ChildProcess } from 'child_process';
import { join } from 'path';

export class McpServerManager {
	private worker: ChildProcess | null = null;
	private isRunning = false;

	async start(projectId: string) {
		if (this.isRunning) return;

		const workerPath = join(__dirname, 'worker.js');

		this.worker = fork(workerPath, [], {
			stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
			env: {
				...process.env,
				NAO_PROJECT_ID: projectId,
			},
		});

		this.worker.on('error', (error) => {
			console.error('[MCP] Worker error:', error);
		});

		this.worker.on('exit', (code) => {
			console.log(`[MCP] Worker exited with code ${code}`);
			this.isRunning = false;
		});

		this.isRunning = true;
		console.log('[MCP] Server started');
	}

	async stop() {
		if (!this.worker || !this.isRunning) return;

		return new Promise<void>((resolve) => {
			this.worker!.once('exit', () => {
				this.isRunning = false;
				resolve();
			});
			this.worker!.kill('SIGTERM');
		});
	}
}

export const mcpServerManager = new McpServerManager();
```

### D. Integration in app.ts

```typescript
// apps/backend/src/app.ts
import { mcpServerManager } from './mcp-server/manager';

export const startServer = async (opts: { port: number; host: string }) => {
	await ensureOrganizationSetup();

	// Start Fastify
	const address = await app.listen({ host: opts.host, port: opts.port });
	app.log.info(`Server is running on ${address}`);

	// Start MCP server (if project context available)
	const defaultProject = await getDefaultProject();
	if (defaultProject) {
		await mcpServerManager.start(defaultProject.id);
	}

	const handleShutdown = async () => {
		await mcpServerManager.stop();
		await posthog.shutdown();
		process.exit(0);
	};

	process.on('SIGINT', handleShutdown);
	process.on('SIGTERM', handleShutdown);
};
```

---

**Document Version:** 1.0
**Last Updated:** 2026-03-09
**Status:** Draft for Review
