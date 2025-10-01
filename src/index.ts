/**
 * Cloudflare AI Fintech Anomaly Detector
 * Main Worker entry point
 */

import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { secureHeaders } from "hono/secure-headers";
import { AppError, createErrorResponse, ERROR_CODES, ErrorSeverity } from "./lib/errors.js";

export interface Env {
  AI: Ai;
  SESSION_MANAGER: DurableObjectNamespace;
  FEEDBACK_LEARNER: DurableObjectNamespace;
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_API_TOKEN?: string;
  ENVIRONMENT?: string;
}

// Extend Hono context variables
interface Variables {
  requestId: string;
}

// Rate limiting configuration
const RATE_LIMIT_CONFIG = {
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 100, // 100 requests per minute per IP
  skipSuccessfulRequests: false,
  skipFailedRequests: false
};

// In-memory rate limiting store (for demo purposes)
// In production, this would use Durable Objects or KV storage
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// Security headers middleware
app.use(
  "*",
  secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "https://api.cloudflare.com"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"]
    },
    crossOriginEmbedderPolicy: false // Disable for Workers compatibility
  })
);

// CORS middleware
app.use(
  "*",
  cors({
    origin: [
      "http://localhost:5173",
      "https://*.pages.dev",
      "https://*.workers.dev"
    ],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "X-Request-ID"],
    credentials: true
  })
);

// Request logging middleware
app.use(
  "*",
  logger((message) => {
    console.log(`[${new Date().toISOString()}] ${message}`);
  })
);

// Request ID middleware
app.use("*", async (c, next) => {
  const requestId = c.req.header("X-Request-ID") || generateRequestId();
  c.set("requestId", requestId);
  c.header("X-Request-ID", requestId);
  await next();
});

// Rate limiting middleware
app.use("/api/*", async (c, next) => {
  const clientIP =
    c.req.header("CF-Connecting-IP") ||
    c.req.header("X-Forwarded-For") ||
    "unknown";
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_CONFIG.windowMs;

  // Clean up old entries
  for (const [ip, data] of rateLimitStore.entries()) {
    if (data.resetTime < windowStart) {
      rateLimitStore.delete(ip);
    }
  }

  // Get or create rate limit data for this IP
  let rateLimitData = rateLimitStore.get(clientIP);
  if (!rateLimitData || rateLimitData.resetTime < windowStart) {
    rateLimitData = { count: 0, resetTime: now + RATE_LIMIT_CONFIG.windowMs };
    rateLimitStore.set(clientIP, rateLimitData);
  }

  // Check rate limit
  if (rateLimitData.count >= RATE_LIMIT_CONFIG.maxRequests) {
    const resetIn = Math.ceil((rateLimitData.resetTime - now) / 1000);
    c.header("X-RateLimit-Limit", RATE_LIMIT_CONFIG.maxRequests.toString());
    c.header("X-RateLimit-Remaining", "0");
    c.header("X-RateLimit-Reset", resetIn.toString());

    const error = new AppError(
      ERROR_CODES.AI_RATE_LIMITED,
      "Rate limit exceeded. Please try again later.",
      {
        retryable: true,
        suggestions: [
          `Wait ${resetIn} seconds before trying again`,
          "Reduce the frequency of your requests",
          "Use demo data for testing without rate limits"
        ]
      }
    );

    return c.json(createErrorResponse(error, c.get("requestId")), 429 as any);
  }

  // Increment counter
  rateLimitData.count++;

  // Set rate limit headers
  c.header("X-RateLimit-Limit", RATE_LIMIT_CONFIG.maxRequests.toString());
  c.header(
    "X-RateLimit-Remaining",
    (RATE_LIMIT_CONFIG.maxRequests - rateLimitData.count).toString()
  );
  c.header(
    "X-RateLimit-Reset",
    Math.ceil((rateLimitData.resetTime - now) / 1000).toString()
  );

  await next();
});

// Enhanced global error handler with comprehensive error categorization
app.onError((err, c) => {
  const timestamp = new Date().toISOString();
  console.error(`[${timestamp}] Error:`, err);

  const requestId = (c.get("requestId") as string) || generateRequestId();
  
  // Collect error context
  const errorContext = {
    method: c.req.method,
    url: c.req.url,
    userAgent: c.req.header("User-Agent"),
    ip: c.req.header("CF-Connecting-IP") || c.req.header("X-Forwarded-For"),
    timestamp,
    stack: err.stack
  };

  if (err instanceof AppError) {
    // Enhanced AppError with additional context
    const enhancedError = new AppError(
      err.code,
      err.message,
      {
        ...err,
        details: {
          ...err.details,
          context: errorContext
        }
      }
    );
    
    const statusCode = getStatusCodeFromErrorCode(err.code);
    return c.json(createErrorResponse(enhancedError, requestId), statusCode as any);
  }

  // Enhanced generic error categorization
  let errorCode: string = ERROR_CODES.INTERNAL_ERROR;
  let retryable = true;
  let severity = ErrorSeverity.HIGH;
  let suggestions = [
    "Please try again later",
    "Contact support if the problem persists"
  ];

  const errorMessage = err.message?.toLowerCase() || "";
  const errorName = err.name?.toLowerCase() || "";
  
  // Categorize errors based on type and message patterns
  if (errorMessage.includes("timeout") || errorMessage.includes("timed out") || errorName === "timeouterror") {
    errorCode = ERROR_CODES.TIMEOUT;
    severity = ErrorSeverity.MEDIUM;
    suggestions = [
      "Try again with a smaller request",
      "Check your internet connection",
      "Break large requests into smaller chunks"
    ];
  } else if (errorMessage.includes("rate limit") || errorMessage.includes("too many requests") || 
             errorMessage.includes("429")) {
    errorCode = ERROR_CODES.AI_RATE_LIMITED;
    severity = ErrorSeverity.MEDIUM;
    suggestions = [
      "Wait a few minutes before trying again",
      "Try processing fewer items at once",
      "Consider upgrading your plan for higher limits"
    ];
  } else if (errorMessage.includes("network") || errorMessage.includes("fetch") || 
             errorMessage.includes("connection") || errorName === "networkerror") {
    errorCode = ERROR_CODES.NETWORK_ERROR;
    severity = ErrorSeverity.MEDIUM;
    suggestions = [
      "Check your internet connection",
      "Try again in a few moments",
      "Ensure all required services are available"
    ];
  } else if (errorMessage.includes("unauthorized") || errorMessage.includes("forbidden") ||
             errorMessage.includes("401") || errorMessage.includes("403")) {
    errorCode = ERROR_CODES.UNAUTHORIZED;
    retryable = false;
    severity = ErrorSeverity.HIGH;
    suggestions = [
      "Check your authentication credentials",
      "Ensure you have permission to access this resource",
      "Contact support if you believe this is an error"
    ];
  } else if (errorMessage.includes("not found") || errorMessage.includes("404")) {
    errorCode = ERROR_CODES.NOT_FOUND;
    retryable = false;
    severity = ErrorSeverity.LOW;
    suggestions = [
      "Check the URL and try again",
      "Ensure the resource exists",
      "Contact support if this should exist"
    ];
  } else if (errorMessage.includes("parse") || errorMessage.includes("json") ||
             errorMessage.includes("syntax")) {
    errorCode = ERROR_CODES.INVALID_INPUT;
    retryable = false;
    severity = ErrorSeverity.LOW;
    suggestions = [
      "Check your input format",
      "Ensure data is properly formatted",
      "Try using the demo data format as a reference"
    ];
  } else if (errorMessage.includes("ai") || errorMessage.includes("model")) {
    errorCode = ERROR_CODES.AI_PROCESSING_FAILED;
    severity = ErrorSeverity.HIGH;
    suggestions = [
      "Try again in a few moments",
      "Use demo data to test the system",
      "Check if AI services are experiencing issues"
    ];
  } else if (errorMessage.includes("session") || errorMessage.includes("expired")) {
    errorCode = ERROR_CODES.SESSION_EXPIRED;
    severity = ErrorSeverity.MEDIUM;
    suggestions = [
      "Refresh the page to create a new session",
      "Try clearing your browser cache",
      "Contact support if sessions keep expiring"
    ];
  }

  const genericError = new AppError(
    errorCode as any,
    err.message || "An unexpected error occurred",
    {
      retryable,
      severity,
      details: { 
        originalError: {
          name: err.name,
          message: err.message,
          stack: err.stack
        }, 
        context: errorContext 
      },
      suggestions
    }
  );

  const statusCode = getStatusCodeFromErrorCode(errorCode);
  
  // Log error details for monitoring
  console.log(`Error categorized: ${errorCode}, Status: ${statusCode}, Retryable: ${retryable}`);
  
  return c.json(createErrorResponse(genericError, requestId), statusCode as any);
});

// Health check endpoint with detailed status
app.get("/health", (c) => {
  const env = c.env;
  const status = {
    status: "ok",
    timestamp: new Date().toISOString(),
    environment: env.ENVIRONMENT || "development",
    services: {
      ai: !!env.AI,
      sessionManager: !!env.SESSION_MANAGER,
      feedbackLearner: !!env.FEEDBACK_LEARNER
    },
    version: "1.0.0"
  };

  return c.json(status);
});

// Import AI service
import { AIService } from "./lib/ai-service.js";

// Test AI integration endpoint
app.post("/api/test-ai", async (c) => {
  try {
    const aiService = new AIService(c.env.AI);
    
    // Test basic AI functionality
    const testResponse = await aiService.generateChatResponse(
      "Hello, can you help me understand transaction anomalies?",
      [],
      []
    );

    return c.json({
      success: true,
      message: "AI integration working",
      testResponse: testResponse.content,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error("AI test failed:", error);
    const appError = new AppError(
      ERROR_CODES.AI_PROCESSING_FAILED,
      "AI integration test failed",
      {
        retryable: true,
        suggestions: [
          "Check Workers AI binding configuration",
          "Verify account has Workers AI enabled",
          "Try again in a few moments"
        ]
      }
    );
    
    return c.json(createErrorResponse(appError, c.get("requestId")), 500 as any);
  }
});

// Test AI streaming endpoint
app.post("/api/test-ai-stream", async (c) => {
  try {
    const aiService = new AIService(c.env.AI);
    
    // Set up streaming response
    const stream = new ReadableStream({
      async start(controller) {
        try {
          const encoder = new TextEncoder();
          
          // Send initial message
          controller.enqueue(encoder.encode("data: " + JSON.stringify({
            type: "start",
            message: "Starting AI stream test..."
          }) + "\n\n"));

          // Stream AI response
          const responseStream = aiService.streamChatResponse(
            "Explain what transaction anomalies are in simple terms",
            [],
            []
          );

          for await (const chunk of responseStream) {
            controller.enqueue(encoder.encode("data: " + JSON.stringify({
              type: "chunk",
              content: chunk
            }) + "\n\n"));
          }

          // Send completion message
          controller.enqueue(encoder.encode("data: " + JSON.stringify({
            type: "end",
            message: "Stream completed successfully"
          }) + "\n\n"));

          controller.close();
        } catch (error) {
          console.error("Streaming error:", error);
          const encoder = new TextEncoder();
          controller.enqueue(encoder.encode("data: " + JSON.stringify({
            type: "error",
            message: "Streaming failed: " + (error as Error).message
          }) + "\n\n"));
          controller.close();
        }
      }
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
        "Access-Control-Allow-Origin": "*"
      }
    });
  } catch (error) {
    console.error("AI streaming test failed:", error);
    const appError = new AppError(
      ERROR_CODES.AI_PROCESSING_FAILED,
      "AI streaming test failed",
      {
        retryable: true,
        suggestions: [
          "Check Workers AI streaming support",
          "Verify network connectivity",
          "Try the non-streaming endpoint first"
        ]
      }
    );
    
    return c.json(createErrorResponse(appError, c.get("requestId")), 500 as any);
  }
});

// Import required services and types
import { createAnomalyDetectionService } from "./lib/anomaly-detection.js";
import { getDemoDataset, getDemoDatasetList } from "./lib/demo-data.js";
import { validateTransactionData } from "./lib/validation.js";
import type {
  AnalyzeTransactionsRequest,
  AnalyzeTransactionsResponse,
  ChatMessageRequest,
  ChatMessageResponse,
  FeedbackRequest,
  FeedbackResponse,
  SessionDataResponse,
  DemoDataResponse,
  Transaction,
  AnalysisResult,
  ChatMessage
} from "./types/index.js";

// POST /api/analyze - Analyze transactions for anomalies
app.post("/api/analyze", async (c) => {
  try {
    const requestBody: AnalyzeTransactionsRequest = await c.req.json();
    const { sessionId, transactions, userId } = requestBody;

    // Validate input
    if (!transactions || !Array.isArray(transactions) || transactions.length === 0) {
      const error = new AppError(
        ERROR_CODES.INVALID_INPUT,
        "Transactions array is required and must not be empty",
        {
          retryable: false,
          suggestions: [
            "Provide a valid transactions array",
            "Use demo data if you need sample transactions"
          ]
        }
      );
      return c.json(createErrorResponse(error, c.get("requestId")), 400 as any);
    }

    // Validate and parse transactions
    const validatedTransactions: Transaction[] = [];
    for (let i = 0; i < transactions.length; i++) {
      try {
        const validated = validateTransactionData(transactions[i]);
        validatedTransactions.push(validated);
      } catch (error) {
        const appError = new AppError(
          ERROR_CODES.INVALID_TRANSACTION_FORMAT,
          `Invalid transaction at index ${i}: ${error instanceof Error ? error.message : 'Unknown error'}`,
          {
            retryable: false,
            suggestions: [
              "Check transaction format: {date, merchant, amount, type}",
              "Ensure date is in YYYY-MM-DD format",
              "Ensure amount is a positive number",
              "Ensure type is 'Debit' or 'Credit'"
            ]
          }
        );
        return c.json(createErrorResponse(appError, c.get("requestId")), 400 as any);
      }
    }

    // Get or create session
    let currentSessionId: string = sessionId || "";
    if (!currentSessionId) {
      const sessionManagerId = c.env.SESSION_MANAGER.idFromName("default");
      const sessionManager = c.env.SESSION_MANAGER.get(sessionManagerId);
      
      const sessionResponse = await sessionManager.fetch("http://internal/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: "createSession",
          userId: userId || "anonymous"
        })
      });
      
      const sessionResult = await sessionResponse.json() as any;
      if (!sessionResult.success) {
        const error = new AppError(
          ERROR_CODES.SESSION_CREATION_FAILED,
          "Failed to create session",
          {
            retryable: true,
            suggestions: ["Try again", "Contact support if problem persists"]
          }
        );
        return c.json(createErrorResponse(error, c.get("requestId")), 500 as any);
      }
      
      currentSessionId = sessionResult.sessionId;
    }

    // Add transactions to session
    const sessionManagerId = c.env.SESSION_MANAGER.idFromName("default");
    const sessionManager = c.env.SESSION_MANAGER.get(sessionManagerId);
    
    await sessionManager.fetch("http://internal/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        method: "addTransaction",
        sessionId: currentSessionId,
        data: { transactions: validatedTransactions }
      })
    });

    // Perform anomaly detection
    const aiService = new AIService(c.env.AI);
    const anomalyService = createAnomalyDetectionService(aiService, {
      enableAI: true,
      sensitivity: "medium"
    });

    const detectionResult = await anomalyService.analyzeTransactions(validatedTransactions);

    // Create analysis result
    const analysisResult: AnalysisResult = {
      id: `analysis_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`,
      sessionId: currentSessionId,
      timestamp: new Date(),
      totalTransactions: validatedTransactions.length,
      flaggedTransactions: detectionResult.flaggedTransactions.length,
      anomalies: detectionResult.anomalies,
      summary: detectionResult.summary
    };

    // Store analysis result in session
    await sessionManager.fetch("http://internal/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        method: "addAnalysisResult",
        sessionId: currentSessionId,
        data: { result: analysisResult }
      })
    });

    const response: AnalyzeTransactionsResponse = {
      sessionId: currentSessionId,
      results: analysisResult,
      flaggedTransactions: detectionResult.flaggedTransactions
    };

    return c.json(response);

  } catch (error) {
    console.error("Analysis error:", error);
    const appError = new AppError(
      ERROR_CODES.INTERNAL_ERROR,
      "Failed to analyze transactions",
      {
        retryable: true,
        suggestions: [
          "Try again with fewer transactions",
          "Use demo data to test the system",
          "Contact support if problem persists"
        ]
      }
    );
    return c.json(createErrorResponse(appError, c.get("requestId")), 500 as any);
  }
});

// POST /api/chat - Chat with AI about transactions
app.post("/api/chat", async (c) => {
  try {
    const requestBody: ChatMessageRequest = await c.req.json();
    const { sessionId, message } = requestBody;

    // Validate input
    if (!sessionId || !message?.trim()) {
      const error = new AppError(
        ERROR_CODES.INVALID_INPUT,
        "Session ID and message are required",
        {
          retryable: false,
          suggestions: [
            "Provide a valid session ID",
            "Provide a non-empty message"
          ]
        }
      );
      return c.json(createErrorResponse(error, c.get("requestId")), 400 as any);
    }

    // Get session data
    const sessionManagerId = c.env.SESSION_MANAGER.idFromName("default");
    const sessionManager = c.env.SESSION_MANAGER.get(sessionManagerId);
    
    const sessionResponse = await sessionManager.fetch("http://internal/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        method: "getSession",
        sessionId
      })
    });

    const sessionResult = await sessionResponse.json() as any;
    if (!sessionResult.success) {
      const error = new AppError(
        ERROR_CODES.SESSION_NOT_FOUND,
        "Session not found",
        {
          retryable: false,
          suggestions: [
            "Create a new session by analyzing transactions first",
            "Check that the session ID is correct"
          ]
        }
      );
      return c.json(createErrorResponse(error, c.get("requestId")), 404 as any);
    }

    const sessionData = sessionResult.session;

    // Add user message to chat history
    const userMessage: ChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`,
      role: "user",
      content: message.trim(),
      timestamp: new Date()
    };

    await sessionManager.fetch("http://internal/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        method: "addChatMessage",
        sessionId,
        data: { message: userMessage }
      })
    });

    // Generate AI response
    const aiService = new AIService(c.env.AI);
    const aiResponse = await aiService.generateChatResponse(
      message,
      sessionData.transactions || [],
      sessionData.chatHistory || []
    );

    // Create assistant message
    const assistantMessage: ChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`,
      role: "assistant",
      content: aiResponse.content,
      timestamp: new Date(),
      metadata: {
        transactionIds: aiResponse.metadata?.flaggedTransactionIds,
        analysisType: aiResponse.metadata?.anomalyTypes?.join(', ')
      }
    };

    // Add assistant message to chat history
    await sessionManager.fetch("http://internal/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        method: "addChatMessage",
        sessionId,
        data: { message: assistantMessage }
      })
    });

    const response: ChatMessageResponse = {
      sessionId,
      response: assistantMessage,
      context: {
        relatedTransactions: sessionData.transactions?.filter((t: Transaction) => 
          aiResponse.metadata?.flaggedTransactionIds?.includes(t.id)
        )
      }
    };

    return c.json(response);

  } catch (error) {
    console.error("Chat error:", error);
    const appError = new AppError(
      ERROR_CODES.AI_PROCESSING_FAILED,
      "Failed to generate chat response",
      {
        retryable: true,
        suggestions: [
          "Try rephrasing your question",
          "Check that your session has transaction data",
          "Try again in a moment"
        ]
      }
    );
    return c.json(createErrorResponse(appError, c.get("requestId")), 500 as any);
  }
});

// GET /api/session/{sessionId} - Get session data
app.get("/api/session/:sessionId", async (c) => {
  try {
    const sessionId = c.req.param("sessionId");

    if (!sessionId) {
      const error = new AppError(
        ERROR_CODES.INVALID_INPUT,
        "Session ID is required",
        {
          retryable: false,
          suggestions: ["Provide a valid session ID in the URL path"]
        }
      );
      return c.json(createErrorResponse(error, c.get("requestId")), 400 as any);
    }

    // Get session data
    const sessionManagerId = c.env.SESSION_MANAGER.idFromName("default");
    const sessionManager = c.env.SESSION_MANAGER.get(sessionManagerId);
    
    const sessionResponse = await sessionManager.fetch("http://internal/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        method: "getSession",
        sessionId
      })
    });

    const sessionResult = await sessionResponse.json() as any;
    if (!sessionResult.success) {
      const error = new AppError(
        ERROR_CODES.SESSION_NOT_FOUND,
        "Session not found",
        {
          retryable: false,
          suggestions: [
            "Check that the session ID is correct",
            "Create a new session by analyzing transactions"
          ]
        }
      );
      return c.json(createErrorResponse(error, c.get("requestId")), 404 as any);
    }

    const response: SessionDataResponse = {
      session: sessionResult.session
    };

    return c.json(response);

  } catch (error) {
    console.error("Session retrieval error:", error);
    const appError = new AppError(
      ERROR_CODES.INTERNAL_ERROR,
      "Failed to retrieve session data",
      {
        retryable: true,
        suggestions: [
          "Try again",
          "Contact support if problem persists"
        ]
      }
    );
    return c.json(createErrorResponse(appError, c.get("requestId")), 500 as any);
  }
});

// POST /api/feedback - Submit feedback on flagged transactions
app.post("/api/feedback", async (c) => {
  try {
    const requestBody: FeedbackRequest = await c.req.json();
    const { sessionId, transactionId, feedback, explanation, userId } = requestBody;

    // Validate input
    if (!sessionId || !transactionId || !feedback) {
      const error = new AppError(
        ERROR_CODES.INVALID_INPUT,
        "Session ID, transaction ID, and feedback are required",
        {
          retryable: false,
          suggestions: [
            "Provide sessionId, transactionId, and feedback",
            "Feedback must be 'true_positive', 'false_positive', or 'uncertain'"
          ]
        }
      );
      return c.json(createErrorResponse(error, c.get("requestId")), 400 as any);
    }

    if (!["true_positive", "false_positive", "uncertain"].includes(feedback)) {
      const error = new AppError(
        ERROR_CODES.INVALID_INPUT,
        "Invalid feedback value",
        {
          retryable: false,
          suggestions: [
            "Feedback must be 'true_positive', 'false_positive', or 'uncertain'"
          ]
        }
      );
      return c.json(createErrorResponse(error, c.get("requestId")), 400 as any);
    }

    // Get session data to find the transaction and its anomaly flag
    const sessionManagerId = c.env.SESSION_MANAGER.idFromName("default");
    const sessionManager = c.env.SESSION_MANAGER.get(sessionManagerId);
    
    const sessionResponse = await sessionManager.fetch("http://internal/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        method: "getSession",
        sessionId
      })
    });

    const sessionResult = await sessionResponse.json() as any;
    if (!sessionResult.success) {
      const error = new AppError(
        ERROR_CODES.SESSION_NOT_FOUND,
        "Session not found",
        {
          retryable: false,
          suggestions: ["Check that the session ID is correct"]
        }
      );
      return c.json(createErrorResponse(error, c.get("requestId")), 404 as any);
    }

    const sessionData = sessionResult.session;
    const transaction = sessionData.transactions?.find((t: Transaction) => t.id === transactionId);

    if (!transaction) {
      const error = new AppError(
        ERROR_CODES.NOT_FOUND,
        "Transaction not found in session",
        {
          retryable: false,
          suggestions: ["Check that the transaction ID is correct"]
        }
      );
      return c.json(createErrorResponse(error, c.get("requestId")), 404 as any);
    }

    if (!transaction.anomalyFlags || transaction.anomalyFlags.length === 0) {
      const error = new AppError(
        ERROR_CODES.INVALID_INPUT,
        "Transaction has no anomaly flags to provide feedback on",
        {
          retryable: false,
          suggestions: ["Only flagged transactions can receive feedback"]
        }
      );
      return c.json(createErrorResponse(error, c.get("requestId")), 400 as any);
    }

    // Submit feedback to FeedbackLearner
    const feedbackLearnerId = c.env.FEEDBACK_LEARNER.idFromName("default");
    const feedbackLearner = c.env.FEEDBACK_LEARNER.get(feedbackLearnerId);

    // Use the first anomaly flag for feedback (in a real system, you might want to handle multiple flags)
    const originalFlag = transaction.anomalyFlags[0];

    const feedbackResponse = await feedbackLearner.fetch("http://internal/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: userId || sessionData.userId || "anonymous",
        transactionId,
        originalFlag,
        feedback,
        explanation
      })
    });

    const feedbackResult = await feedbackResponse.json() as any;
    if (!feedbackResult.success) {
      const error = new AppError(
        ERROR_CODES.INTERNAL_ERROR,
        "Failed to record feedback",
        {
          retryable: true,
          suggestions: ["Try again", "Contact support if problem persists"]
        }
      );
      return c.json(createErrorResponse(error, c.get("requestId")), 500 as any);
    }

    const response: FeedbackResponse = {
      success: true,
      updatedProfile: feedbackResult.updatedProfile
    };

    return c.json(response);

  } catch (error) {
    console.error("Feedback error:", error);
    const appError = new AppError(
      ERROR_CODES.INTERNAL_ERROR,
      "Failed to submit feedback",
      {
        retryable: true,
        suggestions: [
          "Try again",
          "Contact support if problem persists"
        ]
      }
    );
    return c.json(createErrorResponse(appError, c.get("requestId")), 500 as any);
  }
});

// WebSocket endpoint for real-time chat
app.get("/api/ws", async (c) => {
  const upgradeHeader = c.req.header("Upgrade");
  if (upgradeHeader !== "websocket") {
    const error = new AppError(
      ERROR_CODES.BAD_REQUEST,
      "WebSocket upgrade required",
      {
        retryable: false,
        suggestions: [
          "Use a WebSocket client to connect to this endpoint",
          "Ensure the Upgrade header is set to 'websocket'"
        ]
      }
    );
    return c.json(createErrorResponse(error, c.get("requestId")), 400 as any);
  }

  const sessionId = c.req.query("sessionId");
  const userId = c.req.query("userId");

  if (!sessionId || !userId) {
    return new Response("Missing sessionId or userId query parameters", { status: 400 });
  }

  // Forward the WebSocket upgrade to the SessionManager Durable Object
  const sessionManagerId = c.env.SESSION_MANAGER.idFromName("default");
  const sessionManager = c.env.SESSION_MANAGER.get(sessionManagerId);

  // Forward the original request to the Durable Object
  const url = new URL(c.req.url);
  url.pathname = "/ws";
  
  const wsRequest = new Request(url.toString(), {
    headers: c.req.raw.headers,
    method: c.req.method
  });

  return sessionManager.fetch(wsRequest);
});

// GET /api/demo-data - Load demo transaction data
app.get("/api/demo-data", async (c) => {
  try {
    const datasetName = c.req.query("dataset") || "basic";

    // Get available datasets if no specific dataset requested
    if (datasetName === "list") {
      const datasets = getDemoDatasetList();
      return c.json({
        datasets,
        message: "Available demo datasets"
      });
    }

    // Get specific dataset
    const dataset = getDemoDataset(datasetName);
    if (!dataset) {
      const error = new AppError(
        ERROR_CODES.NOT_FOUND,
        `Demo dataset '${datasetName}' not found`,
        {
          retryable: false,
          suggestions: [
            "Use ?dataset=list to see available datasets",
            "Try 'basic', 'advanced', 'mixed', 'travel', 'ecommerce', 'subscription', 'retail', or 'business'"
          ]
        }
      );
      return c.json(createErrorResponse(error, c.get("requestId")), 404 as any);
    }

    const response: DemoDataResponse = {
      transactions: dataset.transactions,
      description: dataset.description,
      expectedAnomalies: dataset.expectedAnomalies.map(a => a.description)
    };

    return c.json(response);

  } catch (error) {
    console.error("Demo data error:", error);
    const appError = new AppError(
      ERROR_CODES.INTERNAL_ERROR,
      "Failed to load demo data",
      {
        retryable: true,
        suggestions: [
          "Try again",
          "Try a different dataset",
          "Contact support if problem persists"
        ]
      }
    );
    return c.json(createErrorResponse(appError, c.get("requestId")), 500 as any);
  }
});

// 404 handler
app.notFound((c) => {
  const error = new AppError(
    ERROR_CODES.NOT_FOUND,
    "The requested resource was not found",
    {
      retryable: false,
      suggestions: [
        "Check the URL and try again",
        "Refer to the API documentation for available endpoints"
      ]
    }
  );

  return c.json(
    createErrorResponse(error, c.get("requestId") as string),
    404 as any
  );
});

// Utility functions
function generateRequestId(): string {
  return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

function getStatusCodeFromErrorCode(errorCode: string): number {
  const statusMap: Record<string, number> = {
    [ERROR_CODES.INVALID_INPUT]: 400,
    [ERROR_CODES.INVALID_TRANSACTION_FORMAT]: 400,
    [ERROR_CODES.INVALID_CSV_FORMAT]: 400,
    [ERROR_CODES.MISSING_REQUIRED_FIELD]: 400,
    [ERROR_CODES.BAD_REQUEST]: 400,
    [ERROR_CODES.UNAUTHORIZED]: 401,
    [ERROR_CODES.FORBIDDEN]: 403,
    [ERROR_CODES.NOT_FOUND]: 404,
    [ERROR_CODES.SESSION_NOT_FOUND]: 404,
    [ERROR_CODES.AI_RATE_LIMITED]: 429,
    [ERROR_CODES.AI_PROCESSING_FAILED]: 500,
    [ERROR_CODES.AI_TIMEOUT]: 500,
    [ERROR_CODES.SESSION_CREATION_FAILED]: 500,
    [ERROR_CODES.STORAGE_ERROR]: 500,
    [ERROR_CODES.DATA_CORRUPTION]: 500,
    [ERROR_CODES.DURABLE_OBJECT_UNAVAILABLE]: 503,
    [ERROR_CODES.NETWORK_ERROR]: 503,
    [ERROR_CODES.TIMEOUT]: 503,
    [ERROR_CODES.SERVICE_UNAVAILABLE]: 503,
    [ERROR_CODES.INTERNAL_ERROR]: 500
  };

  return statusMap[errorCode] || 500;
}

export default app;

// Export Durable Object classes
export { SessionManager } from "./durable-objects/SessionManager";
export { FeedbackLearner } from "./durable-objects/FeedbackLearner";
