"""MCP configuration template generator."""

import os
from pathlib import Path


def get_nao_mcp_server_path() -> str:
    """Get the absolute path to the Nao MCP server.

    Returns:
        str: Absolute path to the MCP server index.js file.
    """
    # Try to find the mcp-server directory relative to the CLI
    cli_dir = Path(__file__).parent.parent.parent.parent
    mcp_server_path = cli_dir / "mcp-server" / "dist" / "index.js"

    # Check if it exists, otherwise return a placeholder path
    if mcp_server_path.exists():
        return str(mcp_server_path.resolve())

    # Return a path template that users need to update
    return "/path/to/nao/mcp-server/dist/index.js"


def generate_metabase_template() -> dict:
    """Generate default MCP configuration with Metabase server example.

    Returns:
        dict: MCP configuration with a Metabase server example that uses
              environment variables for credentials.
    """
    return {
        "mcpServers": {
            "metabase": {
                "command": "npx",
                "args": ["-y", "@getnao/metabase-mcp-server@latest"],
                "env": {
                    "METABASE_URL": "${METABASE_URL}",
                    "METABASE_API_KEY": "${METABASE_API_KEY}",
                },
            }
        }
    }


def generate_nao_template() -> dict:
    """Generate MCP configuration with Nao analytics server.

    Returns:
        dict: MCP configuration with Nao MCP server that connects to
              the local Nao backend API.
    """
    nao_api_url = os.getenv("NAO_API_URL", "http://localhost:5005")

    return {
        "mcpServers": {
            "nao": {
                "command": "node",
                "args": [get_nao_mcp_server_path()],
                "env": {
                    "NAO_API_URL": nao_api_url,
                    "NAO_TIMEOUT": "30000",
                    "NAO_MCP_LOG_LEVEL": "info",
                },
            }
        }
    }


def generate_default_template() -> dict:
    """Generate default MCP configuration with Nao server.

    Returns:
        dict: MCP configuration with Nao MCP server by default.
    """
    return generate_nao_template()
