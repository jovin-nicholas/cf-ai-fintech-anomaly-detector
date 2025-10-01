/**
 * Enhanced AI Service for transaction anomaly detection with comprehensive error handling
 */

import type { Transaction, AnomalyFlag, ChatMessage } from '../types';
import { 
  AppError, 
  ErrorCreators, 
  withRetry, 
  DEFAULT_RETRY_CONFIG,
  isOnline,
  createOfflineError 
} from './errors.js';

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

export class EnhancedAIService {
  private ai: Ai;

  constructor(ai: Ai) {
    this.ai = ai;
  }

  /**
   * Map AI service errors to appropriate AppError types
   */
  private mapAIError(error: any): AppError {
    if (error instanceof AppError) {
      return error;
    }

    const errorMessage = error?.message || 'Unknown AI error';
    
    // Check for specific AI error patterns
    if (errorMessage.includes('rate limit') || errorMessage.includes('429')) {
      return ErrorCreators.aiRateLimited();
    }
    
    if (errorMessage.includes('timeout') || errorMessage.includes('408')) {
      return ErrorCreators.aiTimeout();
    }
    
    if (errorMessage.includes('model not found') || errorMessage.includes('404')) {
      return new AppError(
        'AI_MODEL_NOT_FOUND',
        'AI model is not available',
        {
          severity: 'HIGH',
          retryable: false,
          suggestions: [
            'Check if the AI service is properly configured',
            'Try again later when the service is restored'
          ]
        }
      );
    }

    // Default to generic AI processing error
    return ErrorCreators.aiProcessingFailed({ originalError: error });
  }

  /**
   * Analyze transactions for anomalies using Llama 3.1 with retry logic and fallback
   */
  async analyzeTransactions(transactions: Transaction[]): Promise<AIAnalysisResult> {
    // Check if user is online
    if (!isOnline()) {
      throw createOfflineError();
    }

    try {
      return await withRetry(
        async () => {
          const prompt = this.buildAnomalyDetectionPrompt(transactions);
          
          const response = await this.ai.run('@cf/meta/llama-3.1-70b-instruct' as any, {
            messages: [
              {
                role: 'system',
                content: this.getSystemPrompt()
              },
              {
                role: 'user',
                content: prompt
              }
            ],
            max_tokens: 2048,
            temperature: 0.1
          }) as any;

          console.log('AI Response received:', JSON.stringify(response, null, 2));
          return this.parseAnalysisResponse(response, transactions);
        },
        {
          maxAttempts: 3,
          baseDelay: 2000,
          retryableErrorCodes: [
            'AI_PROCESSING_FAILED',
            'AI_TIMEOUT',
            'AI_RATE_LIMITED',
            'NETWORK_ERROR',
            'SERVICE_UNAVAILABLE'
          ]
        },
        (attempt, error) => {
          console.log(`AI analysis retry attempt ${attempt}:`, error.message);
        }
      );
    } catch (error) {
      // If all retries fail, return fallback analysis
      console.warn('All AI analysis retries failed, using fallback analysis:', error);
      return this.performFallbackAnalysis(transactions);
    }
  }

  /**
   * Generate chat response with retry logic and graceful degradation
   */
  async generateChatResponse(
    message: string,
    transactions: Transaction[],
    chatHistory: ChatMessage[] = []
  ): Promise<AIResponse> {
    // Check if user is online
    if (!isOnline()) {
      return {
        content: "You're currently offline. Please check your internet connection to use AI chat features."
      };
    }

    try {
      return await withRetry(
        async () => {
          const prompt = this.buildChatPrompt(message, transactions, chatHistory);
          
          const response = await this.ai.run('@cf/meta/llama-3.1-70b-instruct' as any, {
            messages: [
              {
                role: 'system',
                content: this.getChatSystemPrompt()
              },
              ...this.formatChatHistory(chatHistory),
              {
                role: 'user',
                content: prompt
              }
            ],
            max_tokens: 1024,
            temperature: 0.3
          }) as any;

          return {
            content: (response as any).response || 'I apologize, but I couldn\'t process your request. Please try again.',
            metadata: this.extractMetadata((response as any).response || '')
          };
        },
        {
          maxAttempts: 2,
          baseDelay: 1000
        },
        (attempt, error) => {
          console.log(`Chat response retry attempt ${attempt}:`, error.message);
        }
      );
    } catch (error) {
      console.error('Chat response generation failed completely:', error);
      
      // Return a helpful fallback response based on the error
      const appError = this.mapAIError(error);
      
      if (appError.code === 'AI_RATE_LIMITED') {
        return {
          content: "I'm currently experiencing high demand. Please wait a moment and try your question again."
        };
      }
      
      if (appError.code === 'AI_TIMEOUT') {
        return {
          content: "I'm taking longer than usual to respond. Please try asking a simpler question or try again later."
        };
      }
      
      return {
        content: "I'm having trouble processing your request right now. You can still use the transaction analysis features, and I'll be back shortly."
      };
    }
  }

  /**
   * Stream chat responses with error handling
   */
  async *streamChatResponse(
    message: string,
    transactions: Transaction[],
    chatHistory: ChatMessage[] = []
  ): AsyncGenerator<string, void, unknown> {
    // Check if user is online
    if (!isOnline()) {
      yield "You're currently offline. Please check your internet connection to use AI chat features.";
      return;
    }

    try {
      const prompt = this.buildChatPrompt(message, transactions, chatHistory);
      
      const stream = await this.ai.run('@cf/meta/llama-3.1-70b-instruct' as any, {
        messages: [
          {
            role: 'system',
            content: this.getChatSystemPrompt()
          },
          ...this.formatChatHistory(chatHistory),
          {
            role: 'user',
            content: prompt
          }
        ],
        max_tokens: 1024,
        temperature: 0.3,
        stream: true
      }) as any;

      // Handle streaming response with error recovery
      if (stream && typeof stream[Symbol.asyncIterator] === 'function') {
        let hasYieldedContent = false;
        try {
          for await (const chunk of stream) {
            if ((chunk as any).response) {
              yield (chunk as any).response;
              hasYieldedContent = true;
            }
          }
        } catch (streamError) {
          console.error('Streaming error:', streamError);
          if (!hasYieldedContent) {
            yield 'I encountered an error while responding. Let me try a different approach...';
            // Fallback to non-streaming
            const fallbackResponse = await this.generateChatResponse(message, transactions, chatHistory);
            yield fallbackResponse.content;
          }
        }
      } else {
        // Fallback for non-streaming response
        yield (stream as any).response || 'I apologize, but I encountered an issue generating a response.';
      }
    } catch (error) {
      console.error('Streaming chat response failed:', error);
      const errorMessage = this.getStreamingErrorMessage(error);
      yield errorMessage;
    }
  }

  /**
   * Get appropriate error message for streaming failures
   */
  private getStreamingErrorMessage(error: any): string {
    if (error?.message?.includes('rate limit')) {
      return "I'm currently experiencing high demand. Please wait a moment before trying again.";
    }
    
    if (error?.message?.includes('timeout')) {
      return "I'm taking longer than usual to respond. Please try asking a simpler question.";
    }
    
    return "I'm having trouble with the live chat right now. You can still analyze transactions and ask questions using the regular chat.";
  }

  /**
   * Fallback analysis when AI is unavailable
   */
  private performFallbackAnalysis(transactions: Transaction[]): AIAnalysisResult {
    console.log('Performing fallback anomaly analysis');
    
    const flaggedTransactions: string[] = [];
    const anomalies: AnomalyFlag[] = [];
    
    // Simple rule-based detection
    const amounts = transactions.map(t => Math.abs(t.amount));
    const avgAmount = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const maxAmount = Math.max(...amounts);
    
    // Flag unusually large transactions
    transactions.forEach((transaction, index) => {
      const amount = Math.abs(transaction.amount);
      
      if (amount > avgAmount * 3) {
        const transactionId = `tx_${index}`;
        flaggedTransactions.push(transactionId);
        anomalies.push({
          id: `anomaly_${index}`,
          transactionId,
          type: 'amount_outlier',
          confidence: 0.7,
          description: `Transaction amount $${amount.toFixed(2)} is significantly higher than average ($${avgAmount.toFixed(2)})`,
          severity: amount > avgAmount * 5 ? 'high' : 'medium'
        } as AnomalyFlag);
      }
    });
    
    // Check for duplicate transactions
    const seenTransactions = new Map<string, number>();
    transactions.forEach((transaction, index) => {
      const key = `${transaction.merchant}_${Math.abs(transaction.amount)}`;
      const existing = seenTransactions.get(key);
      
      if (existing !== undefined) {
        const transactionId = `tx_${index}`;
        flaggedTransactions.push(transactionId);
        anomalies.push({
          id: `anomaly_dup_${index}`,
          transactionId,
          type: 'duplicate',
          confidence: 0.8,
          description: `Potential duplicate transaction with ${transaction.merchant}`,
          severity: 'medium'
        } as AnomalyFlag);
      } else {
        seenTransactions.set(key, index);
      }
    });

    return {
      flaggedTransactions,
      anomalies,
      summary: anomalies.length > 0 
        ? `Found ${anomalies.length} potential anomalies using rule-based analysis. AI analysis temporarily unavailable.`
        : 'No obvious anomalies detected using rule-based analysis. AI analysis temporarily unavailable.',
      confidence: 0.6 // Lower confidence for rule-based analysis
    };
  }

  // Helper methods (would need to be implemented)
  private buildAnomalyDetectionPrompt(transactions: Transaction[]): string {
    return `Analyze the following transaction data for anomalies...`;
  }

  private getSystemPrompt(): string {
    return 'You are an AI assistant specialized in financial transaction anomaly detection...';
  }

  private getChatSystemPrompt(): string {
    return 'You are a helpful AI assistant for a financial anomaly detection system...';
  }

  private parseAnalysisResponse(response: any, transactions: Transaction[]): AIAnalysisResult {
    // Implementation would parse the AI response
    return {
      flaggedTransactions: [],
      anomalies: [],
      summary: 'Analysis complete',
      confidence: 0.85
    };
  }

  private buildChatPrompt(message: string, transactions: Transaction[], chatHistory: ChatMessage[]): string {
    return `User message: ${message}`;
  }

  private formatChatHistory(chatHistory: ChatMessage[]): any[] {
    return chatHistory.map(msg => ({
      role: msg.role === 'user' ? 'user' : 'assistant',
      content: msg.content
    }));
  }

  private extractMetadata(response: string): any {
    return {};
  }
}