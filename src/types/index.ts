/**
 * Core type definitions for the Fintech Anomaly Detector
 */

export interface Transaction {
  id: string;
  date: string;
  merchant: string;
  amount: number;
  type: "Debit" | "Credit";
  description?: string;
  category?: string;
  isFraud?: boolean;
  confidence?: number;
  anomalyFlags?: AnomalyFlag[];
}

export interface AnomalyFlag {
  type: "duplicate" | "outlier" | "timing" | "merchant" | "amount";
  severity: "low" | "medium" | "high";
  explanation: string;
  confidence: number;
}

export interface SessionData {
  sessionId: string;
  userId: string;
  createdAt: Date;
  lastActivity: Date;
  transactions: Transaction[];
  chatHistory: ChatMessage[];
  analysisResults: AnalysisResult[];
  userPreferences: UserPreferences;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  status?: "sending" | "sent" | "delivered" | "error";
  metadata?: {
    transactionIds?: string[];
    analysisType?: string;
  };
}

// WebSocket message types
export interface WebSocketMessage {
  type: "chat" | "typing" | "status" | "history" | "error";
  data: any;
  messageId?: string;
  sessionId: string;
  timestamp: Date;
}

export interface TypingIndicator {
  userId: string;
  isTyping: boolean;
  timestamp: Date;
}

export interface MessageStatus {
  messageId: string;
  status: ChatMessage["status"];
  timestamp: Date;
}

export interface AnalysisResult {
  id: string;
  sessionId: string;
  timestamp: Date;
  totalTransactions: number;
  flaggedTransactions: number;
  anomalies: AnomalyFlag[];
  summary: string;
}

export interface UserProfile {
  userId: string;
  feedbackHistory: FeedbackRecord[];
  detectionPreferences: DetectionPreferences;
  learningMetrics: LearningMetrics;
}

export interface FeedbackRecord {
  transactionId: string;
  originalFlag: AnomalyFlag;
  userFeedback: "true_positive" | "false_positive" | "uncertain";
  timestamp: Date;
  explanation?: string;
}

export interface DetectionPreferences {
  sensitivity: "low" | "medium" | "high";
  enabledDetectionTypes: AnomalyFlag["type"][];
  customRules: DetectionRule[];
}

export interface DetectionRule {
  id: string;
  name: string;
  condition: string;
  action: "flag" | "ignore";
  priority: number;
}

export interface LearningMetrics {
  totalFeedback: number;
  accuracy: number;
  falsePositiveRate: number;
  lastUpdated: Date;
}

export interface UserPreferences {
  theme: "light" | "dark";
  notifications: boolean;
  autoAnalyze: boolean;
}

// API Request/Response types
export interface AnalyzeTransactionsRequest {
  sessionId?: string;
  transactions: Omit<Transaction, "id" | "anomalyFlags" | "confidence">[];
  userId?: string;
}

export interface AnalyzeTransactionsResponse {
  sessionId: string;
  results: AnalysisResult;
  flaggedTransactions: Transaction[];
}

export interface ChatMessageRequest {
  sessionId: string;
  message: string;
  userId?: string;
}

export interface ChatMessageResponse {
  sessionId: string;
  response: ChatMessage;
  context?: {
    relatedTransactions?: Transaction[];
    analysisUpdate?: AnalysisResult;
  };
}

export interface FeedbackRequest {
  sessionId: string;
  transactionId: string;
  feedback: FeedbackRecord["userFeedback"];
  explanation?: string;
  userId?: string;
}

export interface FeedbackResponse {
  success: boolean;
  updatedProfile?: UserProfile;
}

export interface SessionDataResponse {
  session: SessionData;
}

export interface DemoDataResponse {
  transactions: Transaction[];
  description: string;
  expectedAnomalies: string[];
}

export interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details?: any;
    suggestions?: string[];
    retryable: boolean;
  };
  requestId: string;
  timestamp: string;
}

// AI Service types
export interface AIAnalysisResult {
  flaggedTransactions: string[];
  anomalies: AnomalyFlag[];
  summary: string;
  confidence: number;
}

export interface AIResponse {
  content: string;
  metadata?: {
    flaggedTransactionIds?: string[];
    anomalyTypes?: string[];
  };
}

// Cloudflare Workers AI binding type
export interface Env {
  AI: Ai;
  SESSION_MANAGER: DurableObjectNamespace;
  FEEDBACK_LEARNER: DurableObjectNamespace;
}
