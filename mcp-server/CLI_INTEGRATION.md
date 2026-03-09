# Nao CLI Integration with MCP Server

## Overview

The Nao MCP Server is now integrated with the Nao CLI (`nao-core`), making it seamless for users to enable AI assistant integration when initializing a Nao project.

## How It Works

### 1. Project Initialization

When users run `nao init`, they are prompted to enable the Nao MCP server:

```bash
$ nao init
🚀 nao project initialization

Enter your project name: my-analytics-project
# ... other configuration prompts ...

Enable Nao MCP server for AI assistant integration? [Y/n]: y
✓ Created MCP config file: /path/to/my-analytics-project/agent/mcps/mcp.json
ℹ Nao MCP server will connect to your local backend at http://localhost:5005
ℹ AI assistants like Claude can now query your data through natural language
```

### 2. Generated Configuration

The CLI automatically generates an MCP configuration file at `./agent/mcps/mcp.json` with:

```json
{
  "mcpServers": {
    "nao": {
      "command": "node",
      "args": ["/path/to/nao/mcp-server/dist/index.js"],
      "env": {
        "NAO_API_URL": "http://localhost:5005",
        "NAO_TIMEOUT": "30000",
        "NAO_MCP_LOG_LEVEL": "info"
      }
    }
  }
}
```

### 3. Building the MCP Server

After project initialization, users need to build the MCP server once:

```bash
cd /path/to/nao/mcp-server
npm install
npm run build
```

### 4. Using with AI Assistants

Once configured, users can:

1. Start the Nao backend:
   ```bash
   cd my-analytics-project
   nao chat
   ```

2. Use their AI assistant (e.g., Claude Code) with the MCP server configured

3. Ask natural language questions:
   ```
   "What were our top selling products last quarter?"
   "Show me revenue by region"
   "How many new customers did we acquire this month?"
   ```

## Implementation Details

### CLI Code Changes

#### 1. MCP Template Generator (`cli/nao_core/config/mcp/template.py`)

- Added `generate_nao_template()` function that creates the Nao MCP server configuration
- Added `get_nao_mcp_server_path()` to automatically detect the MCP server location
- Changed `generate_default_template()` to use Nao MCP server as the default (instead of empty config)

#### 2. MCP Config Prompt (`cli/nao_core/config/mcp/__init__.py`)

- Updated `McpConfig.promptConfig()` to ask about Nao MCP server (instead of Metabase)
- Improved user messaging to explain what the MCP server does
- Defaults to enabling the Nao MCP server for new projects

### Configuration Options

The generated MCP configuration includes environment variables:

- `NAO_API_URL` - Nao backend URL (default: `http://localhost:5005`)
- `NAO_TIMEOUT` - Request timeout in milliseconds (default: `30000`)
- `NAO_MCP_LOG_LEVEL` - Logging level: `debug`, `info`, `warn`, `error` (default: `info`)

### Path Resolution

The CLI automatically detects the MCP server path by:
1. Locating the CLI directory
2. Looking for `../mcp-server/dist/index.js` relative to the CLI
3. Using the absolute resolved path if found
4. Falling back to a placeholder path that users can update

## Benefits

1. **Seamless Setup** - Users don't need to manually configure MCP settings
2. **Automatic Discovery** - Path to MCP server is automatically detected
3. **Better Defaults** - Sensible default values for all configuration options
4. **Clear Messaging** - Users understand what MCP integration provides
5. **Flexible** - Users can still decline MCP integration or add additional MCP servers

## Future Enhancements

Potential improvements:
- Add `nao mcp` command for managing the MCP server (start/stop/status)
- Auto-build the MCP server during `nao init`
- Support multiple MCP server profiles
- Integrate MCP server health checks into `nao debug`
- Add MCP server logs to `nao chat` output

## Testing

To test the integration:

1. Create a new Nao project:
   ```bash
   nao init
   ```

2. Accept the MCP server prompt

3. Verify the configuration file was created:
   ```bash
   cat agent/mcps/mcp.json
   ```

4. Build the MCP server:
   ```bash
   cd /path/to/nao/mcp-server
   npm run build
   ```

5. Start the Nao backend:
   ```bash
   nao chat
   ```

6. Test in Claude Code/Agor with natural language queries
