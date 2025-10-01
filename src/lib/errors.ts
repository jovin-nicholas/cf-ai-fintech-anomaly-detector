/**
 * Error response types and utility functions for the Fintech Anomaly Detector
 */

import type { ErrorResponse } from "../types/index.js";

// Error codes for different types of errors
export const ERROR_CODES = {
  // Validation errors
  INVALID_INPUT: "INVALID_INPUT",
  INVALID_TRANSACTION_FORMAT: "INVALID_TRANSACTION_FORMAT",
  INVALID_CSV_FORMAT: "INVALID_CSV_FORMAT",
  MISSING_REQUIRED_FIELD: "MISSING_REQUIRED_FIELD",

  // Processing errors
  AI_PROCESSING_FAILED: "AI_PROCESSING_FAILED",
  AI_TIMEOUT: "AI_TIMEOUT",
  AI_RATE_LIMITED: "AI_RATE_LIMITED",

  // Session errors
  SESSION_NOT_FOUND: "SESSION_NOT_FOUND",
  SESSION_EXPIRED: "SESSION_EXPIRED",
  SESSION_CREATION_FAILED: "SESSION_CREATION_FAILED",

  // Storage errors
  STORAGE_ERROR: "STORAGE_ERROR",
  DATA_CORRUPTION: "DATA_CORRUPTION",
  DURABLE_OBJECT_UNAVAILABLE: "DURABLE_OBJECT_UNAVAILABLE",

  // Network errors
  NETWORK_ERROR: "NETWORK_ERROR",
  TIMEOUT: "TIMEOUT",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
  CONNECTION_FAILED: "CONNECTION_FAILED",
  CONNECTION_TIMEOUT: "CONNECTION_TIMEOUT",
  OFFLINE_MODE: "OFFLINE_MODE",
  WEBSOCKET_ERROR: "WEBSOCKET_ERROR",
  WEBSOCKET_RECONNECT_FAILED: "WEBSOCKET_RECONNECT_FAILED",

  // Authentication/Authorization
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",

  // General errors
  INTERNAL_ERROR: "INTERNAL_ERROR",
  NOT_FOUND: "NOT_FOUND",
  BAD_REQUEST: "BAD_REQUEST"
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

// Error severity levels
export enum ErrorSeverity {
  LOW = "low",
  MEDIUM = "medium",
  HIGH = "high",
  CRITICAL = "critical"
}

// Custom error class for application errors
export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly severity: ErrorSeverity;
  public readonly retryable: boolean;
  public readonly details?: any;
  public readonly suggestions: string[];

  constructor(
    code: ErrorCode,
    message: string,
    options: {
      severity?: ErrorSeverity;
      retryable?: boolean;
      details?: any;
      suggestions?: string[];
      cause?: Error;
    } = {}
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.severity = options.severity || ErrorSeverity.MEDIUM;
    this.retryable = options.retryable || false;
    this.details = options.details;
    this.suggestions = options.suggestions || [];

    if (options.cause) {
      // Store cause in a custom property since Error.cause is not available in all environments
      (this as any).cause = options.cause;
    }
  }
}

// Utility function to create error responses
export function createErrorResponse(
  error: AppError | Error,
  requestId?: string
): ErrorResponse {
  const timestamp = new Date().toISOString();
  const id = requestId || generateRequestId();

  if (error instanceof AppError) {
    return {
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
        suggestions: error.suggestions,
        retryable: error.retryable
      },
      requestId: id,
      timestamp
    };
  }

  // Handle generic errors
  return {
    error: {
      code: ERROR_CODES.INTERNAL_ERROR,
      message: error.message || "An unexpected error occurred",
      retryable: false,
      suggestions: [
        "Please try again later",
        "Contact support if the problem persists"
      ]
    },
    requestId: id,
    timestamp
  };
}

// Predefined error creators for common scenarios
export const ErrorCreators = {
  invalidTransactionFormat: (details?: any) =>
    new AppError(
      ERROR_CODES.INVALID_TRANSACTION_FORMAT,
      "Invalid transaction format provided",
      {
        severity: ErrorSeverity.LOW,
        retryable: false,
        details,
        suggestions: [
          "Use CSV format: Date,Merchant,Amount,Type",
          "Use natural format: YYYY-MM-DD Merchant $Amount",
          "Try loading demo data to see expected format"
        ]
      }
    ),

  invalidCsvFormat: (details?: any) =>
    new AppError(
      ERROR_CODES.INVALID_CSV_FORMAT,
      "Invalid CSV format in uploaded data",
      {
        severity: ErrorSeverity.LOW,
        retryable: false,
        details,
        suggestions: [
          "Ensure CSV has headers: Date,Merchant,Amount,Type",
          "Check that all required fields are present",
          "Verify date format is YYYY-MM-DD"
        ]
      }
    ),

  missingRequiredField: (field: string) =>
    new AppError(
      ERROR_CODES.MISSING_REQUIRED_FIELD,
      `Required field '${field}' is missing or invalid`,
      {
        severity: ErrorSeverity.MEDIUM,
        retryable: false,
        details: { field },
        suggestions: [
          `Ensure '${field}' is provided and valid`,
          "Check the API documentation for required fields"
        ]
      }
    ),

  aiProcessingFailed: (details?: any) =>
    new AppError(
      ERROR_CODES.AI_PROCESSING_FAILED,
      "AI analysis failed to process the transaction data",
      {
        severity: ErrorSeverity.HIGH,
        retryable: true,
        details,
        suggestions: [
          "Try again in a few moments",
          "Reduce the number of transactions if processing a large batch",
          "Use demo data to test the system"
        ]
      }
    ),

  aiTimeout: () =>
    new AppError(
      ERROR_CODES.AI_TIMEOUT,
      "AI analysis timed out while processing transactions",
      {
        severity: ErrorSeverity.MEDIUM,
        retryable: true,
        suggestions: [
          "Try processing fewer transactions at once",
          "Wait a moment and try again",
          "Use demo data for immediate results"
        ]
      }
    ),

  aiRateLimited: () =>
    new AppError(
      ERROR_CODES.AI_RATE_LIMITED,
      "AI service rate limit exceeded",
      {
        severity: ErrorSeverity.MEDIUM,
        retryable: true,
        suggestions: [
          "Wait a few minutes before trying again",
          "Process transactions in smaller batches",
          "Use demo data while waiting"
        ]
      }
    ),

  sessionNotFound: (sessionId: string) =>
    new AppError(
      ERROR_CODES.SESSION_NOT_FOUND,
      "Session not found or has expired",
      {
        severity: ErrorSeverity.LOW,
        retryable: false,
        details: { sessionId },
        suggestions: [
          "Start a new session",
          "Check if the session ID is correct",
          "Sessions expire after 2 hours of inactivity"
        ]
      }
    ),

  sessionExpired: (sessionId: string) =>
    new AppError(
      ERROR_CODES.SESSION_EXPIRED,
      "Session has expired due to inactivity",
      {
        severity: ErrorSeverity.LOW,
        retryable: false,
        details: { sessionId },
        suggestions: [
          "Start a new session to continue",
          "Sessions expire after 2 hours of inactivity"
        ]
      }
    ),

  storageError: (operation: string, details?: any) =>
    new AppError(
      ERROR_CODES.STORAGE_ERROR,
      `Storage operation failed: ${operation}`,
      {
        severity: ErrorSeverity.HIGH,
        retryable: true,
        details,
        suggestions: [
          "Try the operation again",
          "Check your internet connection",
          "Contact support if the problem persists"
        ]
      }
    ),

  durableObjectUnavailable: () =>
    new AppError(
      ERROR_CODES.DURABLE_OBJECT_UNAVAILABLE,
      "Session storage is temporarily unavailable",
      {
        severity: ErrorSeverity.HIGH,
        retryable: true,
        suggestions: [
          "Try again in a few moments",
          "Your session data will be restored when service resumes",
          "Use demo data for immediate testing"
        ]
      }
    ),

  serviceUnavailable: (service: string) =>
    new AppError(
      ERROR_CODES.SERVICE_UNAVAILABLE,
      `${service} service is temporarily unavailable`,
      {
        severity: ErrorSeverity.HIGH,
        retryable: true,
        suggestions: [
          "Try again in a few minutes",
          "Check the service status page",
          "Use demo data while services are restored"
        ]
      }
    ),

  connectionFailed: (details?: any) =>
    new AppError(
      ERROR_CODES.CONNECTION_FAILED,
      "Failed to connect to the service",
      {
        severity: ErrorSeverity.HIGH,
        retryable: true,
        details,
        suggestions: [
          "Check your internet connection",
          "Try refreshing the page",
          "Contact support if the problem persists"
        ]
      }
    ),

  connectionTimeout: () =>
    new AppError(
      ERROR_CODES.CONNECTION_TIMEOUT,
      "Connection timed out",
      {
        severity: ErrorSeverity.MEDIUM,
        retryable: true,
        suggestions: [
          "Check your internet connection",
          "Try again in a few moments",
          "Use a faster internet connection if available"
        ]
      }
    ),

  offlineMode: () =>
    new AppError(
      ERROR_CODES.OFFLINE_MODE,
      "You are currently offline",
      {
        severity: ErrorSeverity.MEDIUM,
        retryable: true,
        suggestions: [
          "Check your internet connection",
          "Some features may be limited while offline",
          "Connect to the internet for full functionality"
        ]
      }
    ),

  websocketError: (details?: any) =>
    new AppError(
      ERROR_CODES.WEBSOCKET_ERROR,
      "WebSocket connection error",
      {
        severity: ErrorSeverity.MEDIUM,
        retryable: true,
        details,
        suggestions: [
          "Trying to reconnect automatically",
          "Chat features may be temporarily limited",
          "Refresh the page if issues persist"
        ]
      }
    ),

  websocketReconnectFailed: () =>
    new AppError(
      ERROR_CODES.WEBSOCKET_RECONNECT_FAILED,
      "Failed to reconnect to chat service",
      {
        severity: ErrorSeverity.HIGH,
        retryable: true,
        suggestions: [
          "Check your internet connection",
          "Refresh the page to restore chat functionality",
          "Use the manual chat option as a fallback"
        ]
      }
    )
};

// Utility function to generate request IDs
function generateRequestId(): string {
  return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

// Utility function to determine if an error is retryable
export function isRetryableError(error: Error | AppError): boolean {
  if (error instanceof AppError) {
    return error.retryable;
  }

  // Check for common retryable error patterns
  const retryablePatterns = [
    /timeout/i,
    /rate limit/i,
    /service unavailable/i,
    /temporary/i,
    /network/i
  ];

  return retryablePatterns.some((pattern) => pattern.test(error.message));
}

// Utility function to get error severity
export function getErrorSeverity(error: Error | AppError): ErrorSeverity {
  if (error instanceof AppError) {
    return error.severity;
  }

  // Default severity for generic errors
  return ErrorSeverity.MEDIUM;
}

// Utility function to format validation errors
export function formatValidationErrors(
  errors: Array<{ field: string; message: string; value?: any }>
): AppError {
  const details = errors.map((error) => ({
    field: error.field,
    message: error.message,
    value: error.value
  }));

  const suggestions = [
    "Check the data format and try again",
    "Refer to the API documentation for correct formats",
    "Use demo data to see expected format"
  ];

  return new AppError(
    ERROR_CODES.INVALID_INPUT,
    `Validation failed: ${errors.length} error(s) found`,
    {
      severity: ErrorSeverity.LOW,
      retryable: false,
      details,
      suggestions
    }
  );
}

// Utility function to handle async operations with error wrapping
export async function withErrorHandling<T>(
  operation: () => Promise<T>,
  errorContext: string
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      ERROR_CODES.INTERNAL_ERROR,
      `${errorContext}: ${error instanceof Error ? error.message : "Unknown error"}`,
      {
        severity: ErrorSeverity.HIGH,
        retryable: true,
        details: { originalError: error },
        suggestions: [
          "Try the operation again",
          "Contact support if the problem persists"
        ]
      }
    );
  }
}

// Retry configuration interface
export interface RetryConfig {
  maxAttempts: number;
  baseDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
  retryableErrorCodes: string[];
}

// Default retry configuration
export const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxAttempts: 3,
  baseDelay: 1000, // 1 second
  maxDelay: 30000, // 30 seconds
  backoffMultiplier: 2,
  retryableErrorCodes: [
    ERROR_CODES.AI_TIMEOUT,
    ERROR_CODES.AI_RATE_LIMITED,
    ERROR_CODES.NETWORK_ERROR,
    ERROR_CODES.CONNECTION_FAILED,
    ERROR_CODES.CONNECTION_TIMEOUT,
    ERROR_CODES.SERVICE_UNAVAILABLE,
    ERROR_CODES.TIMEOUT,
    ERROR_CODES.WEBSOCKET_ERROR
  ]
};

// Utility function for exponential backoff with jitter
export function calculateRetryDelay(attempt: number, config: RetryConfig): number {
  const exponentialDelay = config.baseDelay * Math.pow(config.backoffMultiplier, attempt - 1);
  const jitter = Math.random() * 0.1 * exponentialDelay; // 10% jitter
  return Math.min(exponentialDelay + jitter, config.maxDelay);
}

// Retry wrapper function with exponential backoff
export async function withRetry<T>(
  operation: () => Promise<T>,
  config: Partial<RetryConfig> = {},
  onRetry?: (attempt: number, error: Error) => void
): Promise<T> {
  const finalConfig = { ...DEFAULT_RETRY_CONFIG, ...config };
  let lastError: Error;

  for (let attempt = 1; attempt <= finalConfig.maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error as Error;
      
      // Check if the error is retryable
      const shouldRetry = 
        attempt < finalConfig.maxAttempts && 
        isRetryableError(lastError) &&
        (
          lastError instanceof AppError 
            ? finalConfig.retryableErrorCodes.includes(lastError.code)
            : true
        );

      if (!shouldRetry) {
        throw lastError;
      }

      // Call onRetry callback if provided
      if (onRetry) {
        onRetry(attempt, lastError);
      }

      // Wait before retrying (except on the last attempt)
      if (attempt < finalConfig.maxAttempts) {
        const delay = calculateRetryDelay(attempt, finalConfig);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError!;
}

// Utility function to check if user is online
export function isOnline(): boolean {
  return navigator.onLine;
}

// Utility function to detect offline mode and create appropriate error
export function createOfflineError(): AppError {
  return ErrorCreators.offlineMode();
}

// Network status monitoring utility
export class NetworkStatusMonitor {
  private listeners: Set<(isOnline: boolean) => void> = new Set();
  private _isOnline = navigator.onLine;

  constructor() {
    window.addEventListener('online', this.handleOnline.bind(this));
    window.addEventListener('offline', this.handleOffline.bind(this));
  }

  get isOnline(): boolean {
    return this._isOnline;
  }

  addListener(callback: (isOnline: boolean) => void): void {
    this.listeners.add(callback);
  }

  removeListener(callback: (isOnline: boolean) => void): void {
    this.listeners.delete(callback);
  }

  private handleOnline(): void {
    this._isOnline = true;
    this.notifyListeners();
  }

  private handleOffline(): void {
    this._isOnline = false;
    this.notifyListeners();
  }

  private notifyListeners(): void {
    this.listeners.forEach(listener => listener(this._isOnline));
  }

  destroy(): void {
    window.removeEventListener('online', this.handleOnline.bind(this));
    window.removeEventListener('offline', this.handleOffline.bind(this));
    this.listeners.clear();
  }
}
