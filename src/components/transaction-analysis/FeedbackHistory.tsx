/**
 * Feedback history display component for showing user's past feedback
 */
import React, { useState, useMemo } from 'react';
import { Card } from '../card/Card';
import { Button } from '../button/Button';
import { MessageSquare, CheckCircle, XCircle, AlertCircle, Filter, ArrowUpDown } from 'lucide-react';
import type { FeedbackRecord, Transaction } from '../../types';

export interface FeedbackHistoryProps {
  feedbackHistory: FeedbackRecord[];
  transactions: Transaction[];
  onViewTransaction?: (transactionId: string) => void;
  className?: string;
}

type SortField = 'timestamp' | 'feedback' | 'merchant';
type SortDirection = 'asc' | 'desc';
type FeedbackFilter = 'all' | 'true_positive' | 'false_positive' | 'uncertain';

export const FeedbackHistory: React.FC<FeedbackHistoryProps> = ({
  feedbackHistory,
  transactions,
  onViewTransaction,
  className = ''
}) => {
  const [sortField, setSortField] = useState<SortField>('timestamp');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [feedbackFilter, setFeedbackFilter] = useState<FeedbackFilter>('all');
  const [expandedFeedback, setExpandedFeedback] = useState<Set<string>>(new Set());

  // Create a lookup map for transactions
  const transactionMap = useMemo(() => {
    const map = new Map<string, Transaction>();
    transactions.forEach(t => map.set(t.id, t));
    return map;
  }, [transactions]);

  // Filter and sort feedback
  const processedFeedback = useMemo(() => {
    let filtered = feedbackHistory;

    // Apply feedback filter
    if (feedbackFilter !== 'all') {
      filtered = filtered.filter(f => f.userFeedback === feedbackFilter);
    }

    // Sort feedback
    filtered.sort((a, b) => {
      let aVal: any, bVal: any;

      switch (sortField) {
        case 'timestamp':
          aVal = new Date(a.timestamp).getTime();
          bVal = new Date(b.timestamp).getTime();
          break;
        case 'feedback':
          aVal = a.userFeedback;
          bVal = b.userFeedback;
          break;
        case 'merchant':
          const aTransaction = transactionMap.get(a.transactionId);
          const bTransaction = transactionMap.get(b.transactionId);
          aVal = aTransaction?.merchant || '';
          bVal = bTransaction?.merchant || '';
          break;
        default:
          return 0;
      }

      if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return filtered;
  }, [feedbackHistory, feedbackFilter, sortField, sortDirection, transactionMap]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const toggleExpanded = (feedbackId: string) => {
    setExpandedFeedback(prev => {
      const newSet = new Set(prev);
      if (newSet.has(feedbackId)) {
        newSet.delete(feedbackId);
      } else {
        newSet.add(feedbackId);
      }
      return newSet;
    });
  };

  const getFeedbackIcon = (feedback: FeedbackRecord["userFeedback"]) => {
    switch (feedback) {
      case 'true_positive':
        return <XCircle size={16} className="text-red-600" />;
      case 'false_positive':
        return <CheckCircle size={16} className="text-green-600" />;
      case 'uncertain':
        return <AlertCircle size={16} className="text-yellow-600" />;
    }
  };

  const getFeedbackLabel = (feedback: FeedbackRecord["userFeedback"]) => {
    switch (feedback) {
      case 'true_positive':
        return 'Correctly Flagged';
      case 'false_positive':
        return 'Incorrectly Flagged';
      case 'uncertain':
        return 'Uncertain';
    }
  };

  const getFeedbackStats = () => {
    const total = feedbackHistory.length;
    const truePositives = feedbackHistory.filter(f => f.userFeedback === 'true_positive').length;
    const falsePositives = feedbackHistory.filter(f => f.userFeedback === 'false_positive').length;
    const uncertain = feedbackHistory.filter(f => f.userFeedback === 'uncertain').length;
    
    return { total, truePositives, falsePositives, uncertain };
  };

  const stats = getFeedbackStats();

  if (feedbackHistory.length === 0) {
    return (
      <Card className={className}>
        <div className="p-6 text-center">
          <MessageSquare size={48} className="mx-auto text-neutral-400 mb-4" />
          <h3 className="text-lg font-medium mb-2">No Feedback Yet</h3>
          <p className="text-neutral-600 dark:text-neutral-400">
            When you provide feedback on flagged transactions, it will appear here.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <Card className={className}>
      <div className="p-4 border-b border-neutral-200 dark:border-neutral-700">
        <h3 className="text-lg font-semibold mb-4">Feedback History</h3>
        
        {/* Stats Overview */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
          <div className="text-center p-3 bg-neutral-100 dark:bg-neutral-800 rounded-lg">
            <div className="text-xl font-bold">{stats.total}</div>
            <div className="text-xs text-neutral-600 dark:text-neutral-400">Total</div>
          </div>
          <div className="text-center p-3 bg-red-50 dark:bg-red-900/20 rounded-lg">
            <div className="text-xl font-bold text-red-600">{stats.truePositives}</div>
            <div className="text-xs text-neutral-600 dark:text-neutral-400">Correct</div>
          </div>
          <div className="text-center p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
            <div className="text-xl font-bold text-green-600">{stats.falsePositives}</div>
            <div className="text-xs text-neutral-600 dark:text-neutral-400">Wrong</div>
          </div>
          <div className="text-center p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg">
            <div className="text-xl font-bold text-yellow-600">{stats.uncertain}</div>
            <div className="text-xs text-neutral-600 dark:text-neutral-400">Unsure</div>
          </div>
        </div>

        {/* Filters and Sort */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Filter size={16} />
            <select
              value={feedbackFilter}
              onChange={(e) => setFeedbackFilter(e.target.value as FeedbackFilter)}
              className="text-sm border rounded px-2 py-1 dark:bg-neutral-800"
            >
              <option value="all">All Feedback</option>
              <option value="true_positive">Correct Only</option>
              <option value="false_positive">Wrong Only</option>
              <option value="uncertain">Uncertain Only</option>
            </select>
          </div>
          
          <div className="flex items-center gap-2">
            <ArrowUpDown size={16} />
            <span className="text-sm">Sort by:</span>
            <button
              onClick={() => handleSort('timestamp')}
              className={`text-sm px-2 py-1 rounded transition-colors ${
                sortField === 'timestamp' 
                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300'
                  : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800'
              }`}
            >
              Date {sortField === 'timestamp' && (sortDirection === 'asc' ? '↑' : '↓')}
            </button>
            <button
              onClick={() => handleSort('feedback')}
              className={`text-sm px-2 py-1 rounded transition-colors ${
                sortField === 'feedback' 
                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300'
                  : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800'
              }`}
            >
              Feedback {sortField === 'feedback' && (sortDirection === 'asc' ? '↑' : '↓')}
            </button>
            <button
              onClick={() => handleSort('merchant')}
              className={`text-sm px-2 py-1 rounded transition-colors ${
                sortField === 'merchant' 
                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300'
                  : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800'
              }`}
            >
              Merchant {sortField === 'merchant' && (sortDirection === 'asc' ? '↑' : '↓')}
            </button>
          </div>
        </div>
      </div>

      <div className="max-h-96 overflow-y-auto">
        {processedFeedback.map((feedback, index) => {
          const transaction = transactionMap.get(feedback.transactionId);
          const feedbackId = `${feedback.transactionId}-${feedback.timestamp}`;
          const isExpanded = expandedFeedback.has(feedbackId);

          return (
            <div
              key={feedbackId}
              className="p-4 border-b border-neutral-200 dark:border-neutral-700 last:border-b-0"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    {getFeedbackIcon(feedback.userFeedback)}
                    <span className="font-medium text-sm">
                      {getFeedbackLabel(feedback.userFeedback)}
                    </span>
                    <span className="text-xs text-neutral-600 dark:text-neutral-400">
                      {new Date(feedback.timestamp).toLocaleDateString()} at{' '}
                      {new Date(feedback.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  
                  {transaction ? (
                    <div className="text-sm">
                      <div className="font-medium">{transaction.merchant}</div>
                      <div className="text-neutral-600 dark:text-neutral-400">
                        ${transaction.amount.toFixed(2)} • {transaction.date} • {feedback.originalFlag.type} anomaly
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm text-neutral-500 dark:text-neutral-500">
                      Transaction not found (ID: {feedback.transactionId.substring(0, 8)}...)
                    </div>
                  )}
                  
                  {feedback.explanation && (
                    <div className="mt-2">
                      {isExpanded ? (
                        <div className="text-sm text-neutral-700 dark:text-neutral-300 bg-neutral-50 dark:bg-neutral-800 p-2 rounded">
                          {feedback.explanation}
                        </div>
                      ) : (
                        <button
                          onClick={() => toggleExpanded(feedbackId)}
                          className="text-sm text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 flex items-center gap-1"
                        >
                          <MessageSquare size={12} />
                          Show explanation
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 ml-4">
                  {feedback.explanation && isExpanded && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => toggleExpanded(feedbackId)}
                    >
                      Hide
                    </Button>
                  )}
                  {transaction && onViewTransaction && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onViewTransaction(transaction.id)}
                    >
                      View
                    </Button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {processedFeedback.length === 0 && feedbackFilter !== 'all' && (
        <div className="p-6 text-center text-neutral-600 dark:text-neutral-400">
          No feedback matches the current filter.
        </div>
      )}
    </Card>
  );
};