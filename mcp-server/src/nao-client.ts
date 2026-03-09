import type {
  NaoQueryRequest,
  NaoQueryResponse,
  NaoDatabase,
  NaoProject,
  NaoSchema,
} from "./types/nao-api.js";
import { handleError, NaoQueryError } from "./utils/errors.js";
import { logger } from "./utils/logger.js";

export interface NaoClientConfig {
  baseUrl: string;
  timeout: number;
}

export class NaoClient {
  private baseUrl: string;
  private timeout: number;

  constructor(config: NaoClientConfig) {
    this.baseUrl = config.baseUrl;
    this.timeout = config.timeout;
    logger.info(`NaoClient initialized with baseUrl: ${this.baseUrl}`);
  }

  async query(request: NaoQueryRequest): Promise<NaoQueryResponse> {
    logger.debug("Executing query", request);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeout);

      const response = await fetch(`${this.baseUrl}/api/query`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(request),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        logger.error(`Query failed with status ${response.status}:`, errorText);
        throw new NaoQueryError(
          `Query failed: ${errorText}`,
          response.status
        );
      }

      const result = await response.json();
      logger.debug("Query completed successfully", result);
      return result;
    } catch (error) {
      throw handleError(error);
    }
  }

  async listDatabases(): Promise<NaoDatabase[]> {
    logger.debug("Listing databases");

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeout);

      const response = await fetch(`${this.baseUrl}/api/databases`, {
        method: "GET",
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new NaoQueryError(
          `Failed to list databases: ${errorText}`,
          response.status
        );
      }

      const result = await response.json();
      return result.databases || [];
    } catch (error) {
      throw handleError(error);
    }
  }

  async getSchema(database: string): Promise<NaoSchema> {
    logger.debug(`Getting schema for database: ${database}`);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeout);

      const response = await fetch(
        `${this.baseUrl}/api/schema/${encodeURIComponent(database)}`,
        {
          method: "GET",
          signal: controller.signal,
        }
      );

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new NaoQueryError(
          `Failed to get schema: ${errorText}`,
          response.status
        );
      }

      return await response.json();
    } catch (error) {
      throw handleError(error);
    }
  }

  async listProjects(): Promise<NaoProject[]> {
    logger.debug("Listing projects");

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeout);

      const response = await fetch(`${this.baseUrl}/api/projects`, {
        method: "GET",
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new NaoQueryError(
          `Failed to list projects: ${errorText}`,
          response.status
        );
      }

      const result = await response.json();
      return result.projects || [];
    } catch (error) {
      throw handleError(error);
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const response = await fetch(`${this.baseUrl}/health`, {
        method: "GET",
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      return response.ok;
    } catch (error) {
      logger.warn("Health check failed:", error);
      return false;
    }
  }
}

export function createNaoClient(config?: Partial<NaoClientConfig>): NaoClient {
  const defaultConfig: NaoClientConfig = {
    baseUrl: process.env.NAO_API_URL || "http://localhost:5005",
    timeout: parseInt(process.env.NAO_TIMEOUT || "30000", 10),
  };

  return new NaoClient({ ...defaultConfig, ...config });
}
