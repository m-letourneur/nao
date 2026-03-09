export class NaoClientError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly originalError?: Error
  ) {
    super(message);
    this.name = "NaoClientError";
  }
}

export class NaoConnectionError extends NaoClientError {
  constructor(message: string, originalError?: Error) {
    super(message, undefined, originalError);
    this.name = "NaoConnectionError";
  }
}

export class NaoTimeoutError extends NaoClientError {
  constructor(message: string) {
    super(message);
    this.name = "NaoTimeoutError";
  }
}

export class NaoQueryError extends NaoClientError {
  constructor(message: string, statusCode?: number) {
    super(message, statusCode);
    this.name = "NaoQueryError";
  }
}

export function handleError(error: unknown): NaoClientError {
  if (error instanceof NaoClientError) {
    return error;
  }

  if (error instanceof Error) {
    if (error.message.includes("ECONNREFUSED")) {
      return new NaoConnectionError(
        "Could not connect to Nao backend. Is it running on localhost:5005?",
        error
      );
    }

    if (error.message.includes("timeout")) {
      return new NaoTimeoutError("Request to Nao backend timed out");
    }

    return new NaoClientError(error.message, undefined, error);
  }

  return new NaoClientError("An unknown error occurred");
}
