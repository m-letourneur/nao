import { type ChildProcess, fork } from 'child_process';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export class McpServerManager {
	private worker: ChildProcess | null = null;
	private isRunning = false;

	async start(projectId: string) {
		if (this.isRunning) {
			console.log('[MCP Manager] Server already running');
			return;
		}

		const workerPath = join(__dirname, 'worker.js');

		console.log(`[MCP Manager] Starting worker at: ${workerPath}`);

		this.worker = fork(workerPath, [], {
			stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
			env: {
				...process.env,
				NAO_PROJECT_ID: projectId,
			},
		});

		this.worker.on('error', (error) => {
			console.error('[MCP Manager] Worker error:', error);
		});

		this.worker.on('exit', (code) => {
			console.log(`[MCP Manager] Worker exited with code ${code}`);
			this.isRunning = false;
		});

		this.worker.on('message', (message) => {
			console.log('[MCP Manager] Message from worker:', message);
		});

		this.isRunning = true;
		console.log('[MCP Manager] Server started');
	}

	async stop() {
		if (!this.worker || !this.isRunning) {
			console.log('[MCP Manager] No server to stop');
			return;
		}

		console.log('[MCP Manager] Stopping server...');

		return new Promise<void>((resolve) => {
			this.worker!.once('exit', () => {
				this.isRunning = false;
				console.log('[MCP Manager] Server stopped');
				resolve();
			});
			this.worker!.kill('SIGTERM');

			// Force kill after 5 seconds if graceful shutdown fails
			setTimeout(() => {
				if (this.isRunning && this.worker) {
					console.warn('[MCP Manager] Force killing worker');
					this.worker.kill('SIGKILL');
				}
			}, 5000);
		});
	}

	getStatus() {
		return {
			isRunning: this.isRunning,
			hasWorker: this.worker !== null,
		};
	}
}

export const mcpServerManager = new McpServerManager();
