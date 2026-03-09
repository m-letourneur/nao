# Nao MCP Server

Model Context Protocol server for Nao analytics agent. Enables AI assistants like Claude to interact with Nao's analytics capabilities through standardized MCP tools.

## Overview

The Nao MCP Server wraps Nao's HTTP API and exposes tools that allow Claude to:
- Execute natural language queries against your databases
- List available databases and projects
- Get database schema information
- Interact with Nao's analytics engine seamlessly

## Installation

### Automatic (Recommended)

When you run `nao init`, the CLI will automatically:
1. Ask if you want to enable the Nao MCP server
2. Generate an MCP configuration file at `./agent/mcps/mcp.json`
3. Configure the server to connect to your local Nao backend

Then you just need to build the MCP server:

```bash
cd mcp-server
npm install
npm run build
```

The MCP configuration will be automatically created in your project's `agent/mcps/mcp.json` file.

### Manual

If you want to configure it manually, add to your MCP settings file (e.g., `~/.config/claude/mcp_settings.json`):

```json
{
  "mcpServers": {
    "nao": {
      "command": "node",
      "args": ["/absolute/path/to/nao/mcp-server/dist/index.js"],
      "env": {
        "NAO_API_URL": "http://localhost:5005",
        "NAO_TIMEOUT": "30000",
        "NAO_MCP_LOG_LEVEL": "info"
      }
    }
  }
}
```

### Environment Variables

- `NAO_API_URL` - Nao backend URL (default: `http://localhost:5005`)
- `NAO_TIMEOUT` - Request timeout in milliseconds (default: `30000`)
- `NAO_MCP_LOG_LEVEL` - Log level: `debug`, `info`, `warn`, `error` (default: `info`)

## Usage

### With Nao CLI

1. Start your Nao backend:
   ```bash
   cd your-nao-project
   nao chat
   ```

2. The Nao backend will be available at `http://localhost:5005`

3. In your AI assistant (e.g., Claude Code with Agor), the MCP server will automatically connect and you can ask data questions:
   ```
   "Show me total sales by region"
   "What are the top 10 customers by revenue?"
   "How many orders were placed last month?"
   ```

### How It Works

When you ask a data question, Claude will use the `nao_query` tool to send your question to Nao, which will:
1. Generate the appropriate SQL based on your database schema
2. Execute the query against your database
3. Return results with a natural language answer
4. Optionally include visualizations

## Available Tools

### `nao_query`

Execute a natural language query against Nao's analytics engine.

**Input:**
```typescript
{
  query: string;        // Natural language question
  project?: string;     // Optional project context
  database?: string;    // Optional specific database
}
```

**Output:**
```typescript
{
  answer: string;       // Natural language response
  sql?: string;         // Generated SQL
  results?: any[];      // Query results
  visualization?: {     // Chart/viz data
    type: string;
    data: any;
  };
  error?: string;       // Error message if failed
}
```

## Development

```bash
# Install dependencies
npm install

# Build
npm run build

# Build and watch for changes
npm run dev

# Run tests
npm test

# Run lint
npm run lint
```

## Project Structure

```
mcp-server/
├── src/
│   ├── index.ts          # MCP server entry point
│   ├── nao-client.ts     # HTTP API wrapper
│   ├── tools/
│   │   ├── index.ts      # Tool registry
│   │   └── nao-query.ts  # Query tool implementation
│   ├── types/
│   │   ├── nao-api.ts    # API response types
│   │   └── mcp-tools.ts  # Tool input/output types
│   └── utils/
│       ├── logger.ts     # Logging utility
│       └── errors.ts     # Error handling
├── tests/
├── package.json
├── tsconfig.json
└── README.md
```

## Troubleshooting

### Connection Refused

If you see "Could not connect to Nao backend":
- Ensure Nao backend is running: `npm run dev:backend` (from nao root)
- Check that Nao is listening on `localhost:5005`
- Verify `NAO_API_URL` in your MCP config

### Tool Not Found

If Claude doesn't see the tools:
- Restart Claude Code to reload MCP servers
- Check MCP server logs in stderr
- Verify the server path in your MCP config is correct

### Query Errors

If queries fail:
- Check Nao backend logs
- Verify database connections are configured in Nao
- Ensure you're asking questions about available data

## Contributing

See [NAO_MCP_DESIGN.md](../NAO_MCP_DESIGN.md) for architecture and design decisions.

## License

MIT
