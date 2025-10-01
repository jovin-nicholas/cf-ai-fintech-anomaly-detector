/**
 * Tests for feedback collection and processing workflows
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Transaction, AnomalyFlag, FeedbackRecord, LearningMetrics } from '../src/types';

// Mock data
const mockTransaction: Transaction = {
  id: 'txn_123',
  date: '2024-01-15',
  merchant: 'Test Merchant',
  amount: 150.00,
  type: 'Debit',
  description: 'Test purchase',
  anomalyFlags: [{
    type: 'outlier',
    severity: 'high',
    explanation: 'Amount significantly higher than usual',
    confidence: 85
  }]
};

const mockAnomalyFlag: AnomalyFlag = {
  type: 'outlier',
  severity: 'high',
  explanation: 'Amount significantly higher than usual',
  confidence: 85
};

const mockFeedbackRecord: FeedbackRecord = {
  transactionId: 'txn_123',
  originalFlag: mockAnomalyFlag,
  userFeedback: 'false_positive',
  timestamp: new Date('2024-01-15T10:00:00Z'),
  explanation: 'This is a regular monthly subscription'
};

const mockLearningMetrics: LearningMetrics = {
  totalFeedback: 25,
  accuracy: 87.5,
  falsePositiveRate: 12.5,
  lastUpdated: new Date('2024-01-15T10:00:00Z')
};

describe('Feedback Collection Workflow', () => {
  const mockFetch = vi.fn();
  
  beforeEach(() => {
    global.fetch = mockFetch;
    vi.clearAllMocks();
  });

  it('handles feedback submission API call correctly', async () => {
    // Mock successful API response
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ success: true })
    });

    const submitFeedback = async (
      transactionId: string,
      feedback: FeedbackRecord["userFeedback"],
      explanation?: string
    ) => {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: 'test-session',
          transactionId,
          feedback,
          explanation,
          userId: 'test-user'
        })
      });

      if (!response.ok) {
        throw new Error('Failed to submit feedback');
      }

      return response.json();
    };

    const result = await submitFeedback('txn_123', 'false_positive', 'Test explanation');
    
    expect(mockFetch).toHaveBeenCalledWith('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: 'test-session',
        transactionId: 'txn_123',
        feedback: 'false_positive',
        explanation: 'Test explanation',
        userId: 'test-user'
      })
    });

    expect(result).toEqual({ success: true });
  });

  it('handles API errors gracefully', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error'
    });

    const submitFeedback = async (transactionId: string, feedback: FeedbackRecord["userFeedback"]) => {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: 'test-session',
          transactionId,
          feedback,
          userId: 'test-user'
        })
      });

      if (!response.ok) {
        throw new Error('Failed to submit feedback');
      }

      return response.json();
    };

    await expect(submitFeedback('txn_123', 'true_positive')).rejects.toThrow('Failed to submit feedback');
  });

  it('handles network errors', async () => {
    mockFetch.mockRejectedValue(new Error('Network error'));

    const submitFeedback = async (transactionId: string, feedback: FeedbackRecord["userFeedback"]) => {
      try {
        const response = await fetch('/api/feedback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: 'test-session',
            transactionId,
            feedback,
            userId: 'test-user'
          })
        });

        return response.json();
      } catch (error) {
        throw new Error('Network error occurred');
      }
    };

    await expect(submitFeedback('txn_123', 'true_positive')).rejects.toThrow('Network error occurred');
  });
});

describe('Feedback Data Processing', () => {
  it('calculates learning metrics correctly', () => {
    const feedbackHistory: FeedbackRecord[] = [
      { ...mockFeedbackRecord, userFeedback: 'true_positive' },
      { ...mockFeedbackRecord, transactionId: 'txn_456', userFeedback: 'false_positive' },
      { ...mockFeedbackRecord, transactionId: 'txn_789', userFeedback: 'true_positive' },
      { ...mockFeedbackRecord, transactionId: 'txn_101', userFeedback: 'uncertain' }
    ];

    const calculateMetrics = (history: FeedbackRecord[]): LearningMetrics => {
      const total = history.length;
      const truePositives = history.filter(f => f.userFeedback === 'true_positive').length;
      const falsePositives = history.filter(f => f.userFeedback === 'false_positive').length;
      const uncertain = history.filter(f => f.userFeedback === 'uncertain').length;

      // Calculate accuracy (true positives + half of uncertain as neutral)
      const accuracy = total > 0 ? ((truePositives + (uncertain * 0.5)) / total) * 100 : 0;
      const falsePositiveRate = total > 0 ? (falsePositives / total) * 100 : 0;

      return {
        totalFeedback: total,
        accuracy,
        falsePositiveRate,
        lastUpdated: new Date()
      };
    };

    const metrics = calculateMetrics(feedbackHistory);

    expect(metrics.totalFeedback).toBe(4);
    expect(metrics.accuracy).toBe(62.5); // (2 + 0.5) / 4 * 100
    expect(metrics.falsePositiveRate).toBe(25); // 1 / 4 * 100
  });

  it('filters feedback history by type', () => {
    const feedbackHistory: FeedbackRecord[] = [
      { ...mockFeedbackRecord, userFeedback: 'true_positive' },
      { ...mockFeedbackRecord, transactionId: 'txn_456', userFeedback: 'false_positive' },
      { ...mockFeedbackRecord, transactionId: 'txn_789', userFeedback: 'true_positive' }
    ];

    const filterByType = (history: FeedbackRecord[], type: FeedbackRecord["userFeedback"]) => {
      return history.filter(f => f.userFeedback === type);
    };

    const falsePositives = filterByType(feedbackHistory, 'false_positive');
    expect(falsePositives).toHaveLength(1);
    expect(falsePositives[0].transactionId).toBe('txn_456');

    const truePositives = filterByType(feedbackHistory, 'true_positive');
    expect(truePositives).toHaveLength(2);
  });

  it('calculates accuracy trends over time', () => {
    const feedbackHistory: FeedbackRecord[] = Array.from({ length: 10 }, (_, i) => ({
      ...mockFeedbackRecord,
      transactionId: `txn_${i}`,
      userFeedback: i < 7 ? 'true_positive' as const : 'false_positive' as const,
      timestamp: new Date(`2024-01-${15 + i}T10:00:00Z`)
    }));

    const calculateTrend = (history: FeedbackRecord[]) => {
      const sortedHistory = [...history].sort((a, b) => 
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      );

      if (sortedHistory.length < 2) return { trend: 'stable', change: 0 };

      const firstHalf = sortedHistory.slice(0, Math.floor(sortedHistory.length / 2));
      const secondHalf = sortedHistory.slice(Math.floor(sortedHistory.length / 2));

      const firstAccuracy = (firstHalf.filter(f => f.userFeedback === 'true_positive').length / firstHalf.length) * 100;
      const secondAccuracy = (secondHalf.filter(f => f.userFeedback === 'true_positive').length / secondHalf.length) * 100;

      const change = secondAccuracy - firstAccuracy;
      const trend = change > 5 ? 'improving' : change < -5 ? 'declining' : 'stable';

      return { trend, change };
    };

    const trendData = calculateTrend(feedbackHistory);
    expect(trendData.trend).toBe('declining'); // 100% to 40% accuracy
    expect(trendData.change).toBe(-60);
  });
});

describe('Feedback Validation', () => {
  it('validates feedback type', () => {
    const isValidFeedbackType = (feedback: string): feedback is FeedbackRecord["userFeedback"] => {
      return ['true_positive', 'false_positive', 'uncertain'].includes(feedback);
    };

    expect(isValidFeedbackType('true_positive')).toBe(true);
    expect(isValidFeedbackType('false_positive')).toBe(true);
    expect(isValidFeedbackType('uncertain')).toBe(true);
    expect(isValidFeedbackType('invalid')).toBe(false);
    expect(isValidFeedbackType('')).toBe(false);
  });

  it('validates feedback record structure', () => {
    const isValidFeedbackRecord = (record: any): record is FeedbackRecord => {
      if (!record) return false;
      
      return (
        typeof record.transactionId === 'string' &&
        !!record.originalFlag && // Ensure originalFlag exists
        ['true_positive', 'false_positive', 'uncertain'].includes(record.userFeedback) &&
        record.timestamp instanceof Date
      );
    };

    expect(isValidFeedbackRecord(mockFeedbackRecord)).toBe(true);
    
    const invalidRecord = { ...mockFeedbackRecord, userFeedback: 'invalid' };
    expect(isValidFeedbackRecord(invalidRecord)).toBe(false);

    const incompleteRecord = { transactionId: 'test' };
    expect(isValidFeedbackRecord(incompleteRecord)).toBe(false);
  });

  it('sanitizes feedback explanation', () => {
    const sanitizeExplanation = (explanation?: string): string | undefined => {
      if (!explanation) return undefined;
      
      // Basic sanitization - remove excessive whitespace and limit length
      const sanitized = explanation.trim().slice(0, 500);
      return sanitized.length > 0 ? sanitized : undefined;
    };

    expect(sanitizeExplanation('  Valid explanation  ')).toBe('Valid explanation');
    expect(sanitizeExplanation('')).toBeUndefined();
    expect(sanitizeExplanation('   ')).toBeUndefined();
    expect(sanitizeExplanation(undefined)).toBeUndefined();
    
    const longText = 'a'.repeat(600);
    expect(sanitizeExplanation(longText)).toHaveLength(500);
  });
});