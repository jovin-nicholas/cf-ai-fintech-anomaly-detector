/**
 * Transaction Analysis Display Component
 * 
 * Displays transaction analysis results with:
 * - Transaction table with anomaly highlighting
 * - Filtering and search functionality
 * - Confidence score visualization
 * - Detailed anomaly explanations
 * - Export functionality
 */

import React, { useState, useMemo, useCallback } from 'react';
import { Card } from '@/components/card/Card';
import { Button } from '@/components/button/Button';
import { Input } from '@/components/input/Input';
import { DropdownMenu } from '@/components/dropdown/DropdownMenu';
import { Modal } from '@/components/modal/Modal';
import { Toggle } from '@/components/toggle/Toggle';
import { Loader } from '@/components/loader/Loader';
import { 
  MagnifyingGlass, 
  FunnelSimple, 
  Download, 
  CaretDown, 
  CaretRight,
  Warning,
  ShieldCheck,
  Clock,
  TrendUp,
  X
} from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import type { Transaction, AnomalyFlag, AnalysisResult, FeedbackRecord } from '../../types';
import { FeedbackButtons } from './FeedbackButtons';

interface TransactionAnalysisDisplayProps {
  analysisResult: AnalysisResult;
  transactions: Transaction[];
  onExplainAnomaly?: (transaction: Transaction, anomaly: AnomalyFlag) => Promise<string>;
  onSubmitFeedback?: (transactionId: string, feedback: FeedbackRecord["userFeedback"], explanation?: string) => Promise<void>;
  onExportResults?: () => void;
  existingFeedback?: FeedbackRecord[];
  isLoading?: boolean;
}

type FilterType = 'all' | 'flagged' | 'normal';
type SortField = 'date' | 'amount' | 'merchant' | 'confidence';
type SortDirection = 'asc' | 'desc';

interface FilterState {
  search: string;
  type: FilterType;
  severityFilter: string[];
  dateRange: { start: string; end: string };
}

export const TransactionAnalysisDisplay: React.FC<TransactionAnalysisDisplayProps> = ({
  analysisResult,
  transactions,
  onExplainAnomaly,
  onSubmitFeedback,
  onExportResults,
  existingFeedback = [],
  isLoading = false
}) => {
  const [filters, setFilters] = useState<FilterState>({
    search: '',
    type: 'all',
    severityFilter: [],
    dateRange: { start: '', end: '' }
  });
  
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [expandedTransactions, setExpandedTransactions] = useState<Set<string>>(new Set());
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [anomalyExplanation, setAnomalyExplanation] = useState<string>('');
  const [isExplanationLoading, setIsExplanationLoading] = useState(false);
  const [showExplanationModal, setShowExplanationModal] = useState(false);

  // Filtered and sorted transactions
  const processedTransactions = useMemo(() => {
    let filtered = transactions.filter(transaction => {
      // Search filter
      if (filters.search) {
        const searchLower = filters.search.toLowerCase();
        const matchesSearch = 
          transaction.merchant.toLowerCase().includes(searchLower) ||
          transaction.amount.toString().includes(searchLower) ||
          transaction.date.includes(searchLower) ||
          transaction.description?.toLowerCase().includes(searchLower);
        
        if (!matchesSearch) return false;
      }

      // Type filter
      if (filters.type === 'flagged' && (!transaction.anomalyFlags || transaction.anomalyFlags.length === 0)) {
        return false;
      }
      if (filters.type === 'normal' && transaction.anomalyFlags && transaction.anomalyFlags.length > 0) {
        return false;
      }

      // Severity filter
      if (filters.severityFilter.length > 0 && transaction.anomalyFlags) {
        const hasMatchingSeverity = transaction.anomalyFlags.some(flag => 
          filters.severityFilter.includes(flag.severity)
        );
        if (!hasMatchingSeverity) return false;
      }

      // Date range filter
      if (filters.dateRange.start && transaction.date < filters.dateRange.start) {
        return false;
      }
      if (filters.dateRange.end && transaction.date > filters.dateRange.end) {
        return false;
      }

      return true;
    });

    // Sort
    filtered.sort((a, b) => {
      let aValue: any, bValue: any;
      
      switch (sortField) {
        case 'date':
          aValue = new Date(a.date);
          bValue = new Date(b.date);
          break;
        case 'amount':
          aValue = a.amount;
          bValue = b.amount;
          break;
        case 'merchant':
          aValue = a.merchant.toLowerCase();
          bValue = b.merchant.toLowerCase();
          break;
        case 'confidence':
          aValue = a.confidence || 0;
          bValue = b.confidence || 0;
          break;
        default:
          return 0;
      }

      const comparison = aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
      return sortDirection === 'asc' ? comparison : -comparison;
    });

    return filtered;
  }, [transactions, filters, sortField, sortDirection]);

  const handleSort = useCallback((field: SortField) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  }, [sortField]);

  const toggleTransactionExpansion = useCallback((transactionId: string) => {
    setExpandedTransactions(prev => {
      const newSet = new Set(prev);
      if (newSet.has(transactionId)) {
        newSet.delete(transactionId);
      } else {
        newSet.add(transactionId);
      }
      return newSet;
    });
  }, []);

  const handleExplainAnomaly = useCallback(async (transaction: Transaction, anomaly: AnomalyFlag) => {
    if (!onExplainAnomaly) return;
    
    setSelectedTransaction(transaction);
    setShowExplanationModal(true);
    setIsExplanationLoading(true);
    
    try {
      const explanation = await onExplainAnomaly(transaction, anomaly);
      setAnomalyExplanation(explanation);
    } catch (error) {
      setAnomalyExplanation('Failed to load explanation. Please try again.');
    } finally {
      setIsExplanationLoading(false);
    }
  }, [onExplainAnomaly]);

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'high': return <Warning className="text-red-500" size={16} />;
      case 'medium': return <Clock className="text-yellow-500" size={16} />;
      case 'low': return <TrendUp className="text-blue-500" size={16} />;
      default: return <ShieldCheck className="text-green-500" size={16} />;
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'high': return 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400';
      case 'medium': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-400';
      case 'low': return 'bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-400';
      default: return 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400';
    }
  };

  const exportToCSV = useCallback(() => {
    const headers = ['Date', 'Merchant', 'Amount', 'Type', 'Anomalies', 'Confidence', 'Description'];
    const csvContent = [
      headers.join(','),
      ...processedTransactions.map(t => [
        t.date,
        `"${t.merchant}"`,
        t.amount,
        t.type,
        `"${t.anomalyFlags?.map(f => f.type).join(';') || 'None'}"`,
        t.confidence || 'N/A',
        `"${t.description || ''}"`
      ].join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `transaction-analysis-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    onExportResults?.();
  }, [processedTransactions, onExportResults]);

  if (isLoading) {
    return (
      <Card className="p-8 text-center">
        <Loader size={32} className="mx-auto mb-4" />
        <p className="text-neutral-600 dark:text-neutral-400">Analyzing transactions...</p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Analysis Summary */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold">Transaction Analysis Results</h2>
          <Button
            variant="secondary"
            size="sm"
            onClick={exportToCSV}
            className="flex items-center gap-2"
          >
            <Download size={16} />
            Export CSV
          </Button>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="text-center p-4 bg-neutral-100 dark:bg-neutral-800 rounded-lg">
            <div className="text-2xl font-bold text-blue-600">{analysisResult.totalTransactions}</div>
            <div className="text-sm text-neutral-600 dark:text-neutral-400">Total Transactions</div>
          </div>
          <div className="text-center p-4 bg-neutral-100 dark:bg-neutral-800 rounded-lg">
            <div className="text-2xl font-bold text-red-600">{analysisResult.flaggedTransactions}</div>
            <div className="text-sm text-neutral-600 dark:text-neutral-400">Flagged</div>
          </div>
          <div className="text-center p-4 bg-neutral-100 dark:bg-neutral-800 rounded-lg">
            <div className="text-2xl font-bold text-green-600">
              {analysisResult.totalTransactions - analysisResult.flaggedTransactions}
            </div>
            <div className="text-sm text-neutral-600 dark:text-neutral-400">Normal</div>
          </div>
          <div className="text-center p-4 bg-neutral-100 dark:bg-neutral-800 rounded-lg">
            <div className="text-2xl font-bold text-purple-600">{analysisResult.anomalies.length}</div>
            <div className="text-sm text-neutral-600 dark:text-neutral-400">Anomalies Found</div>
          </div>
        </div>

        <p className="text-neutral-700 dark:text-neutral-300">{analysisResult.summary}</p>
      </Card>

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-wrap gap-4 items-center">
          <div className="flex-1 min-w-[200px]">
            <Input
              placeholder="Search transactions..."
              value={filters.search}
              onValueChange={(value) => setFilters(prev => ({ ...prev, search: value }))}
              preText={<MagnifyingGlass size={16} />}
            />
          </div>
          
          <DropdownMenu
            trigger={
              <Button variant="secondary" size="sm" className="flex items-center gap-2">
                <FunnelSimple size={16} />
                Filter
              </Button>
            }
          >
            <div className="p-4 space-y-4 min-w-[250px]">
              <div>
                <label className="block text-sm font-medium mb-2">Transaction Type</label>
                <select
                  value={filters.type}
                  onChange={(e) => setFilters(prev => ({ ...prev, type: e.target.value as FilterType }))}
                  className="w-full p-2 border rounded dark:bg-neutral-800"
                >
                  <option value="all">All Transactions</option>
                  <option value="flagged">Flagged Only</option>
                  <option value="normal">Normal Only</option>
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-2">Severity</label>
                <div className="space-y-2">
                  {['high', 'medium', 'low'].map(severity => (
                    <label key={severity} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={filters.severityFilter.includes(severity)}
                        onChange={(e) => {
                          setFilters(prev => ({
                            ...prev,
                            severityFilter: e.target.checked
                              ? [...prev.severityFilter, severity]
                              : prev.severityFilter.filter(s => s !== severity)
                          }));
                        }}
                        className="rounded"
                      />
                      <span className="capitalize">{severity}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </DropdownMenu>
        </div>
      </Card>

      {/* Transactions Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-neutral-100 dark:bg-neutral-800">
              <tr>
                <th className="p-3 text-left">
                  <button
                    onClick={() => handleSort('date')}
                    className="flex items-center gap-1 font-medium hover:text-blue-600"
                  >
                    Date
                    {sortField === 'date' && (
                      <CaretDown className={cn('transition-transform', sortDirection === 'asc' && 'rotate-180')} size={12} />
                    )}
                  </button>
                </th>
                <th className="p-3 text-left">
                  <button
                    onClick={() => handleSort('merchant')}
                    className="flex items-center gap-1 font-medium hover:text-blue-600"
                  >
                    Merchant
                    {sortField === 'merchant' && (
                      <CaretDown className={cn('transition-transform', sortDirection === 'asc' && 'rotate-180')} size={12} />
                    )}
                  </button>
                </th>
                <th className="p-3 text-right">
                  <button
                    onClick={() => handleSort('amount')}
                    className="flex items-center gap-1 font-medium hover:text-blue-600 ml-auto"
                  >
                    Amount
                    {sortField === 'amount' && (
                      <CaretDown className={cn('transition-transform', sortDirection === 'asc' && 'rotate-180')} size={12} />
                    )}
                  </button>
                </th>
                <th className="p-3 text-left">Type</th>
                <th className="p-3 text-left">Anomalies</th>
                <th className="p-3 text-right">
                  <button
                    onClick={() => handleSort('confidence')}
                    className="flex items-center gap-1 font-medium hover:text-blue-600 ml-auto"
                  >
                    Confidence
                    {sortField === 'confidence' && (
                      <CaretDown className={cn('transition-transform', sortDirection === 'asc' && 'rotate-180')} size={12} />
                    )}
                  </button>
                </th>
                <th className="p-3 w-12"></th>
              </tr>
            </thead>
            <tbody>
              {processedTransactions.map((transaction) => {
                const isExpanded = expandedTransactions.has(transaction.id);
                const hasAnomalies = transaction.anomalyFlags && transaction.anomalyFlags.length > 0;
                
                return (
                  <React.Fragment key={transaction.id}>
                    <tr 
                      className={cn(
                        'border-b hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors',
                        hasAnomalies && 'bg-red-50 dark:bg-red-900/10 border-red-200 dark:border-red-800'
                      )}
                    >
                      <td className="p-3 text-sm">{transaction.date}</td>
                      <td className="p-3">
                        <div className="font-medium">{transaction.merchant}</div>
                        {transaction.description && (
                          <div className="text-xs text-neutral-600 dark:text-neutral-400 truncate">
                            {transaction.description}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        <span className={cn(
                          'font-mono',
                          transaction.type === 'Debit' ? 'text-red-600' : 'text-green-600'
                        )}>
                          ${transaction.amount.toFixed(2)}
                        </span>
                      </td>
                      <td className="p-3">
                        <span className={cn(
                          'px-2 py-1 rounded-full text-xs',
                          transaction.type === 'Debit' 
                            ? 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400'
                            : 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400'
                        )}>
                          {transaction.type}
                        </span>
                      </td>
                      <td className="p-3">
                        {hasAnomalies ? (
                          <div className="flex flex-wrap gap-1">
                            {transaction.anomalyFlags!.slice(0, 2).map((flag, index) => (
                              <span
                                key={index}
                                className={cn(
                                  'px-2 py-1 rounded-full text-xs flex items-center gap-1',
                                  getSeverityColor(flag.severity)
                                )}
                              >
                                {getSeverityIcon(flag.severity)}
                                {flag.type}
                              </span>
                            ))}
                            {transaction.anomalyFlags!.length > 2 && (
                              <span className="text-xs text-neutral-600 dark:text-neutral-400">
                                +{transaction.anomalyFlags!.length - 2} more
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-neutral-600 dark:text-neutral-400">None</span>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        {transaction.confidence !== undefined ? (
                          <div className="flex items-center gap-2 justify-end">
                            <div className="w-12 bg-neutral-200 dark:bg-neutral-700 rounded-full h-2">
                              <div
                                className={cn(
                                  'h-2 rounded-full transition-all',
                                  transaction.confidence >= 80 ? 'bg-green-500' :
                                  transaction.confidence >= 60 ? 'bg-yellow-500' : 'bg-red-500'
                                )}
                                style={{ width: `${transaction.confidence}%` }}
                              />
                            </div>
                            <span className="text-xs font-mono w-8">{transaction.confidence}%</span>
                          </div>
                        ) : (
                          <span className="text-xs text-neutral-600 dark:text-neutral-400">N/A</span>
                        )}
                      </td>
                      <td className="p-3">
                        {hasAnomalies && (
                          <button
                            onClick={() => toggleTransactionExpansion(transaction.id)}
                            className="text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
                          >
                            {isExpanded ? <CaretDown size={16} /> : <CaretRight size={16} />}
                          </button>
                        )}
                      </td>
                    </tr>
                    
                    {isExpanded && hasAnomalies && (
                      <tr>
                        <td colSpan={7} className="p-4 bg-neutral-50 dark:bg-neutral-800/50">
                          <div className="space-y-3">
                            <h4 className="font-medium text-sm">Anomaly Details</h4>
                            {transaction.anomalyFlags!.map((flag, index) => (
                              <div key={index} className="border rounded-lg p-3 bg-white dark:bg-neutral-900">
                                <div className="flex items-start justify-between">
                                  <div className="flex-1">
                                    <div className="flex items-center gap-2 mb-2">
                                      {getSeverityIcon(flag.severity)}
                                      <span className="font-medium capitalize">{flag.type} Anomaly</span>
                                      <span className={cn(
                                        'px-2 py-1 rounded-full text-xs',
                                        getSeverityColor(flag.severity)
                                      )}>
                                        {flag.severity} severity
                                      </span>
                                    </div>
                                    <p className="text-sm text-neutral-700 dark:text-neutral-300 mb-2">
                                      {flag.explanation}
                                    </p>
                                    <div className="flex items-center justify-between">
                                      <div className="text-xs text-neutral-600 dark:text-neutral-400">
                                        Confidence: {flag.confidence}%
                                      </div>
                                      {onSubmitFeedback && (
                                        <FeedbackButtons
                                          transaction={transaction}
                                          anomalyFlag={flag}
                                          onSubmitFeedback={onSubmitFeedback}
                                          existingFeedback={existingFeedback.find(f => f.transactionId === transaction.id)}
                                        />
                                      )}
                                    </div>
                                  </div>
                                  {onExplainAnomaly && (
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      onClick={() => handleExplainAnomaly(transaction, flag)}
                                    >
                                      Explain
                                    </Button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
          
          {processedTransactions.length === 0 && (
            <div className="p-8 text-center text-neutral-600 dark:text-neutral-400">
              No transactions match your current filters.
            </div>
          )}
        </div>
      </Card>

      {/* Anomaly Explanation Modal */}
      <Modal
        isOpen={showExplanationModal}
        onClose={() => setShowExplanationModal(false)}
        clickOutsideToClose={true}
      >
        <div className="p-6 max-w-lg w-full">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold">Anomaly Explanation</h3>
            <button
              onClick={() => setShowExplanationModal(false)}
              className="text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
            >
              <X size={20} />
            </button>
          </div>
          
          {selectedTransaction && (
            <div className="mb-4 p-3 bg-neutral-100 dark:bg-neutral-800 rounded-lg">
              <div className="font-medium">{selectedTransaction.merchant}</div>
              <div className="text-sm text-neutral-600 dark:text-neutral-400">
                {selectedTransaction.date} • ${selectedTransaction.amount.toFixed(2)}
              </div>
            </div>
          )}
          
          <div className="mb-6">
            {isExplanationLoading ? (
              <div className="flex items-center justify-center p-8">
                <Loader size={24} />
              </div>
            ) : (
              <p className="text-neutral-700 dark:text-neutral-300 leading-relaxed">
                {anomalyExplanation}
              </p>
            )}
          </div>
          
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setShowExplanationModal(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};