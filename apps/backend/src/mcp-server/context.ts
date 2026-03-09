import * as projectQueries from '../queries/project.queries.js';
import type { ToolContext } from './types.js';

export async function createToolContext(projectId: string): Promise<ToolContext> {
	const project = await projectQueries.retrieveProjectById(projectId);
	if (!project) {
		throw new Error(`Project not found: ${projectId}`);
	}

	const settings = await projectQueries.getAgentSettings(projectId);

	return {
		projectId,
		userId: '', // Will be set based on MCP connection auth in future phases
		projectFolder: project.path || '',
		agentSettings: settings,
		queryResults: new Map(),
	};
}
