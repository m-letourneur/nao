#!/bin/bash
# Quick test to verify the MCP server can start

echo "Testing MCP server startup..."
echo '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' | timeout 5 node dist/index.js 2>&1 | head -20
