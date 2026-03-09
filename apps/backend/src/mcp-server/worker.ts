import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

import { createToolContext } from './context.js';
import { mcpToolRegistry } from './tools/registry.js';

const projectId = process.env.NAO_PROJECT_ID;
if (!projectId) {
	console.error('NAO_PROJECT_ID environment variable required');
	process.exit(1);
}

// TypeScript now knows projectId is defined due to the exit above
const validProjectId: string = projectId;

const server = new Server({ name: 'nao', version: '1.0.0' }, { capabilities: { tools: {} } });

// Initialize context once
let context: Awaited<ReturnType<typeof createToolContext>> | null = null;

async function initializeContext() {
	try {
		context = await createToolContext(validProjectId);
		console.error(`[MCP Worker] Initialized context for project: ${validProjectId}`);
	} catch (error) {
		console.error('[MCP Worker] Failed to initialize context:', error);
		process.exit(1);
	}
}

server.setRequestHandler(ListToolsRequestSchema, async () => {
	console.error('[MCP Worker] Listing tools');
	return {
		tools: mcpToolRegistry.list(),
	};
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
	console.error(`[MCP Worker] Executing tool: ${request.params.name}`);

	if (!context) {
		return {
			content: [
				{
					type: 'text',
					text: JSON.stringify({
						error: 'Context not initialized',
					}),
				},
			],
			isError: true,
		};
	}

	try {
		const result = await mcpToolRegistry.execute(request.params.name, request.params.arguments || {}, context);

		return {
			content: [
				{
					type: 'text',
					text: JSON.stringify(result, null, 2),
				},
			],
		};
	} catch (error) {
		console.error('[MCP Worker] Tool execution error:', error);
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

async function main() {
	console.error('[MCP Worker] Starting...');

	await initializeContext();

	const transport = new StdioServerTransport();
	await server.connect(transport);

	console.error('[MCP Worker] Connected to stdio transport');
}

main().catch((error) => {
	console.error('[MCP Worker] Fatal error:', error);
	process.exit(1);
});
