import type { Tool } from '@modelcontextprotocol/sdk/types.js';

import type { AgentSettings } from '../types/agent-settings.js';

export interface ToolContext {
	projectId: string;
	userId: string;
	projectFolder: string;
	agentSettings: AgentSettings | null;
	queryResults: Map<string, unknown>;
}

export interface ToolDefinition {
	definition: Tool;
	execute: (args: Record<string, unknown>, context: ToolContext) => Promise<unknown>;
}
