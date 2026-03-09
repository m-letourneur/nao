import type { Tool } from '@modelcontextprotocol/sdk/types.js';

import type { ToolContext, ToolDefinition } from '../types.js';

export class McpToolRegistry {
	private tools: Map<string, ToolDefinition> = new Map();

	constructor() {
		// Tools will be registered here in Phase 2
	}

	register(name: string, tool: ToolDefinition) {
		this.tools.set(name, tool);
	}

	list(): Tool[] {
		return Array.from(this.tools.values()).map((t) => t.definition);
	}

	async execute(name: string, args: Record<string, unknown>, context: ToolContext): Promise<unknown> {
		// Remove 'nao_' prefix if present
		const toolName = name.replace(/^nao_/, '');
		const tool = this.tools.get(toolName);

		if (!tool) {
			throw new Error(`Tool not found: ${name}`);
		}

		return tool.execute(args, context);
	}
}

export const mcpToolRegistry = new McpToolRegistry();
