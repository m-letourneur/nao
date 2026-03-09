# Nao MCP Server Design

## Overview

The Nao MCP Server is a Model Context Protocol server that wraps Nao's HTTP API, enabling AI assistants (like Claude) to interact with Nao's analytics capabilities through standardized MCP tools.

## Architecture

### High-Level Flow

```
Claude Code Session (Agor)
    ↓
MCP Protocol (stdio)
    ↓
Nao MCP Server (TypeScript)
    ↓
HTTP Client
    ↓
Nao Backend API (localhost:5005)
    ↓
Database Queries / Analytics
```

### Components

#### 1. MCP Server (`src/index.ts`)
- Implements MCP stdio transport
- Registers and exposes tools
- Handles tool invocation requests
- Manages server lifecycle

#### 2. Nao HTTP Client (`src/nao-client.ts`)
- Wraps Nao's REST API endpoints
- Handles authentication (if needed)
- Manages connection to localhost:5005
- Provides typed interfaces for API responses

#### 3. Tool Implementations (`src/tools/`)
- `nao_query.ts` - Execute natural language queries against Nao
- `nao_list_databases.ts` - List available databases
- `nao_get_schema.ts` - Get database schema information
- `nao_list_projects.ts` - List Nao projects
- Additional tools as needed

## MCP Tools

### MVP Tool: `nao_query`

**Purpose**: Allow Claude to ask data questions in natural language through Nao's analytics engine.

**Input Schema**:
```typescript
{
  query: string;          // Natural language question
  project?: string;       // Optional project context
  database?: string;      // Optional specific database
}
```

**Output**:
```typescript
{
  answer: string;         // Natural language response
  sql?: string;           // Generated SQL (if applicable)
  results?: any[];        // Query results
  visualization?: object; // Chart/viz data (if applicable)
  error?: string;         // Error message if query failed
}
```

### Additional Tools (Future)

#### `nao_list_databases`
- Lists all available databases in the current project
- No input parameters
- Returns array of database names and connection info

#### `nao_get_schema`
- Get schema information for a specific database
- Input: `{ database: string }`
- Returns tables, columns, types, relationships

#### `nao_list_projects`
- Lists all Nao projects
- No input parameters
- Returns project names and metadata

#### `nao_sync_datasource`
- Trigger a data source sync
- Input: `{ datasource: string }`
- Returns sync status

## Technical Stack

- **Runtime**: Node.js / Bun
- **Language**: TypeScript
- **MCP SDK**: `@modelcontextprotocol/sdk`
- **HTTP Client**: `fetch` (native) or `axios`
- **Build**: `tsup` or `tsc`

## Installation & Configuration

### User Installation

1. User installs the MCP server:
```bash
cd mcp-server
npm install
npm run build
```

2. User adds to their MCP settings (`~/.config/claude/mcp_settings.json` or Agor config):
```json
{
  "mcpServers": {
    "nao": {
      "command": "node",
      "args": ["/path/to/nao/mcp-server/dist/index.js"],
      "env": {
        "NAO_API_URL": "http://localhost:5005"
      }
    }
  }
}
```

3. MCP server auto-starts when Claude Code session begins

### Configuration Options

Environment variables:
- `NAO_API_URL` - Nao backend URL (default: `http://localhost:5005`)
- `NAO_PROJECT` - Default project name
- `NAO_TIMEOUT` - Request timeout in ms (default: 30000)

## Implementation Plan

### Phase 1: MVP (Current Sprint)
- [ ] Set up TypeScript project structure
- [ ] Implement basic MCP server with stdio transport
- [ ] Create Nao HTTP client wrapper
- [ ] Implement `nao_query` tool
- [ ] Test with Claude Code in Agor
- [ ] Document installation/usage

### Phase 2: Extended Tools
- [ ] Add `nao_list_databases` tool
- [ ] Add `nao_get_schema` tool
- [ ] Add `nao_list_projects` tool
- [ ] Improve error handling
- [ ] Add logging/debugging support

### Phase 3: Advanced Features
- [ ] Support for streaming responses
- [ ] Cache management
- [ ] Multi-project support
- [ ] Authentication/authorization
- [ ] Rate limiting

## API Endpoints (Nao Backend)

Endpoints the MCP server will call:

- `POST /api/query` - Execute natural language query
- `GET /api/projects` - List projects
- `GET /api/databases` - List databases
- `GET /api/schema/:database` - Get schema
- `POST /api/sync` - Trigger sync

(Exact endpoints TBD - will verify against actual Nao backend implementation)

## Error Handling

The MCP server should gracefully handle:
- Nao backend not running (connection refused)
- Invalid queries
- Timeout errors
- Database connection errors
- Invalid project/database references

All errors should be returned as structured responses to Claude with helpful context.

## Testing Strategy

1. **Unit Tests**: Test individual tools and client methods
2. **Integration Tests**: Test against running Nao backend
3. **E2E Tests**: Test full flow with MCP client
4. **Manual Testing**: Use with Claude Code in Agor sessions

## Success Criteria

MVP is successful when:
- Claude can ask "Show me total sales by region" through the MCP tool
- The query is processed by Nao's backend
- Results are returned to Claude in a usable format
- Claude can interpret and present the results to the user
- The integration works seamlessly in Agor sessions

## Directory Structure

```
mcp-server/
├── src/
│   ├── index.ts              # MCP server entry point
│   ├── nao-client.ts         # HTTP API wrapper
│   ├── tools/
│   │   ├── index.ts          # Tool registry
│   │   ├── nao-query.ts      # Query tool implementation
│   │   ├── list-databases.ts # List databases tool
│   │   └── get-schema.ts     # Get schema tool
│   ├── types/
│   │   ├── nao-api.ts        # API response types
│   │   └── mcp-tools.ts      # Tool input/output types
│   └── utils/
│       ├── logger.ts         # Logging utility
│       └── errors.ts         # Error handling
├── tests/
│   ├── unit/
│   └── integration/
├── package.json
├── tsconfig.json
├── README.md
└── NAO_MCP_DESIGN.md         # This file
```

## Security Considerations

- MCP server runs locally, communicates with local Nao backend only
- No external network access required
- User credentials/database connections managed by Nao backend
- MCP server is read-only by default (queries only, no mutations)

## Future Enhancements

- Support for multiple Nao instances
- Websocket support for real-time updates
- Tool to save/load queries
- Integration with Nao's visualization engine
- Support for parameterized queries
- Query history and caching
