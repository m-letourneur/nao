import type { NaoClient } from "../nao-client.js";
import type { NaoQueryToolInput, NaoQueryToolOutput } from "../types/mcp-tools.js";
import { logger } from "../utils/logger.js";
import { NaoClientError } from "../utils/errors.js";

export async function executeNaoQuery(
  client: NaoClient,
  input: NaoQueryToolInput
): Promise<NaoQueryToolOutput> {
  logger.info(`Executing query: ${input.query}`);

  try {
    const response = await client.query({
      query: input.query,
      project: input.project,
      database: input.database,
    });

    return {
      answer: response.answer,
      sql: response.sql,
      results: response.results,
      visualization: response.visualization,
      error: response.error,
    };
  } catch (error) {
    logger.error("Query execution failed:", error);

    if (error instanceof NaoClientError) {
      return {
        answer: "",
        error: error.message,
      };
    }

    return {
      answer: "",
      error: error instanceof Error ? error.message : "Unknown error occurred",
    };
  }
}

export const naoQueryTool = {
  name: "nao_query",
  description:
    "Execute a natural language query against Nao's analytics engine. " +
    "Nao will interpret the question, generate SQL, and return results with an answer. " +
    "Use this to ask data questions like 'Show me total sales by region' or 'What are the top 10 customers?'",
  inputSchema: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description: "Natural language question about the data",
      },
      project: {
        type: "string",
        description: "Optional project name to query against",
      },
      database: {
        type: "string",
        description: "Optional specific database to query",
      },
    },
    required: ["query"],
  },
};
