#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { createNaoClient } from "./nao-client.js";
import { tools, executeNaoQuery } from "./tools/index.js";
import { logger } from "./utils/logger.js";
import type { NaoQueryToolInput } from "./types/mcp-tools.js";

const server = new Server(
  {
    name: "nao-mcp-server",
    version: "0.1.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

const naoClient = createNaoClient();

server.setRequestHandler(ListToolsRequestSchema, async () => {
  logger.debug("Listing available tools");
  return {
    tools,
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  logger.info(`Tool called: ${request.params.name}`);

  try {
    switch (request.params.name) {
      case "nao_query": {
        const input = request.params.arguments as unknown as NaoQueryToolInput;

        if (!input?.query) {
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  error: "Query parameter is required",
                }),
              },
            ],
          };
        }

        const result = await executeNaoQuery(naoClient, input);

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      default:
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: `Unknown tool: ${request.params.name}`,
              }),
            },
          ],
        };
    }
  } catch (error) {
    logger.error("Error executing tool:", error);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            error: error instanceof Error ? error.message : "Unknown error",
          }),
        },
      ],
    };
  }
});

async function main() {
  logger.info("Starting Nao MCP Server...");

  const isHealthy = await naoClient.healthCheck();
  if (!isHealthy) {
    logger.warn(
      "Warning: Could not connect to Nao backend. " +
        "Make sure Nao is running on the configured URL."
    );
  } else {
    logger.info("Successfully connected to Nao backend");
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);

  logger.info("Nao MCP Server running on stdio");
}

main().catch((error) => {
  logger.error("Fatal error:", error);
  process.exit(1);
});
