/**
 * Fintech Anomaly Detector Application
 * 
 * Main application interface for transaction analysis with:
 * - File upload for CSV transaction data
 * - Demo data loading capabilities  
 * - Real-time AI analysis
 * - Transaction analysis display with filtering
 * - Export functionality
 */

import React, { useState, useCallback, useRef } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/card/Card';
import { Textarea } from '@/components/textarea/Textarea';
import { Loader } from '@/components/loader/Loader';
import { TransactionAnalysisDisplay } from '@/components/transaction-analysis/TransactionAnalysisDisplay';
import { ConfidenceDistribution, AnomalyConfidenceCard } from '@/components/transaction-analysis/ConfidenceVisualization';
import { FeedbackHistory, FeedbackImpactVisualization } from '@/components/transaction-analysis';
import { exportTransactionsAsCSV } from '@/components/transaction-analysis/ExportUtils';
import { getDemoDatasetList, getDemoDataset } from './lib/demo-data';
import { parseCSVData, parseManualInput } from './lib/parsers';
import { 
  Upload, 
  FileText, 
  PlayCircle, 
  Moon, 
  Sun, 
  Download,
  MagnifyingGlass,
  Warning,
  Database
} from '@phosphor-icons/react';
import type { Transaction, AnalysisResult, AnomalyFlag, FeedbackRecord, LearningMetrics } from './types';

interface AnalyzeResponse {
  sessionId: string;
  results: AnalysisResult;
  flaggedTransactions: Transaction[];
}

export default function FintechApp() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const savedTheme = localStorage.getItem('theme');
    return (savedTheme as 'dark' | 'light') || 'dark';
  });
  
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [currentStep, setCurrentStep] = useState<'input' | 'analysis' | 'results'>('input');
  const [manualInput, setManualInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [feedbackHistory, setFeedbackHistory] = useState<FeedbackRecord[]>([]);
  const [learningMetrics, setLearningMetrics] = useState<LearningMetrics>({
    totalFeedback: 0,
    accuracy: 85,
    falsePositiveRate: 15,
    lastUpdated: new Date()
  });
  const [showFeedbackHistory, setShowFeedbackHistory] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Apply theme
  React.useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  const resetApp = useCallback(() => {
    setTransactions([]);
    setAnalysisResult(null);
    setCurrentStep('input');
    setError(null);
    setManualInput('');
    setSessionId(null);
  }, []);

  const handleFileUpload = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      if (content) {
        const parseResult = parseCSVData(content);
        if (parseResult.transactions && parseResult.transactions.length > 0) {
          setTransactions(parseResult.transactions);
          setCurrentStep('analysis');
          setError(null);
        } else {
          setError(parseResult.errors?.join(', ') || 'Failed to parse CSV file');
        }
      }
    };
    reader.readAsText(file);
  }, []);

  const handleManualInput = useCallback(() => {
    if (!manualInput.trim()) {
      setError('Please enter transaction data');
      return;
    }

    const parseResult = parseManualInput(manualInput);
    if (parseResult.isValid && parseResult.data) {
      setTransactions(parseResult.data);
      setCurrentStep('analysis');
      setError(null);
    } else {
      setError(parseResult.errors?.join(', ') || 'Failed to parse transaction data');
    }
  }, [manualInput]);

  const handleDemoDataLoad = useCallback((datasetName: string) => {
    const dataset = getDemoDataset(datasetName);
    if (dataset) {
      setTransactions(dataset.transactions);
      setCurrentStep('analysis');
      setError(null);
    } else {
      setError('Failed to load demo dataset');
    }
  }, []);

  const analyzeTransactions = useCallback(async () => {
    if (transactions.length === 0) {
      setError('No transactions to analyze');
      return;
    }

    setIsAnalyzing(true);
    setError(null);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          transactions,
          sessionId: sessionId,
          userId: 'demo-user'
        })
      });

      if (!response.ok) {
        throw new Error(`Analysis failed: ${response.statusText}`);
      }

      const data: AnalyzeResponse = await response.json();
      
      // Update transactions with analysis results
      const updatedTransactions = transactions.map(t => {
        const flaggedTransaction = data.flaggedTransactions.find(ft => ft.id === t.id);
        return flaggedTransaction || t;
      });
      
      setTransactions(updatedTransactions);
      setAnalysisResult(data.results);
      setSessionId(data.sessionId);
      setCurrentStep('results');
      
    } catch (error) {
      console.error('Analysis error:', error);
      setError(error instanceof Error ? error.message : 'Analysis failed');
    } finally {
      setIsAnalyzing(false);
    }
  }, [transactions, sessionId]);

  const handleExplainAnomaly = useCallback(async (transaction: Transaction, anomaly: AnomalyFlag): Promise<string> => {
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: `Explain why this transaction was flagged: ${transaction.date} ${transaction.merchant} $${transaction.amount} - ${anomaly.type} anomaly`,
          sessionId: sessionId,
          userId: 'demo-user'
        })
      });

      if (!response.ok) {
        throw new Error('Failed to get explanation');
      }

      const data = await response.json() as { response?: string };
      return data.response || 'Unable to generate explanation';
    } catch (error) {
      console.error('Explanation error:', error);
      return 'Failed to load explanation. Please try again.';
    }
  }, [sessionId]);

  const handleSubmitFeedback = useCallback(async (
    transactionId: string, 
    feedback: FeedbackRecord["userFeedback"], 
    explanation?: string
  ): Promise<void> => {
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sessionId: sessionId,
          transactionId,
          feedback,
          explanation,
          userId: 'demo-user'
        })
      });

      if (!response.ok) {
        throw new Error('Failed to submit feedback');
      }

      const result = await response.json() as { success: boolean; updatedProfile?: any };
      
      if (result.success) {
        // Update feedback history
        const transaction = transactions.find(t => t.id === transactionId);
        if (transaction?.anomalyFlags?.[0]) {
          const newFeedback: FeedbackRecord = {
            transactionId,
            originalFlag: transaction.anomalyFlags[0],
            userFeedback: feedback,
            timestamp: new Date(),
            explanation
          };
          
          setFeedbackHistory(prev => [...prev, newFeedback]);
          
          // Update learning metrics
          setLearningMetrics(prev => ({
            ...prev,
            totalFeedback: prev.totalFeedback + 1,
            lastUpdated: new Date()
          }));
        }
      } else {
        throw new Error('Feedback submission failed');
      }
    } catch (error) {
      console.error('Feedback error:', error);
      throw error;
    }
  }, [sessionId, transactions]);

  const handleExport = useCallback(() => {
    if (!analysisResult || transactions.length === 0) return;
    
    exportTransactionsAsCSV(transactions, analysisResult, {
      includeAnomalyDetails: true,
      includeNormalTransactions: true
    });
  }, [transactions, analysisResult]);

  const renderInputStep = () => (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold mb-2">Fintech Anomaly Detector</h1>
        <p className="text-neutral-600 dark:text-neutral-400">
          Upload transaction data or use demo datasets to detect suspicious patterns
        </p>
      </div>

      {/* File Upload */}
      <Card className="p-6">
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Upload size={20} />
          Upload CSV File
        </h2>
        <div className="space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            onChange={handleFileUpload}
            className="hidden"
          />
          <Button
            onClick={() => fileInputRef.current?.click()}
            variant="secondary"
            className="w-full h-12"
          >
            <FileText size={20} className="mr-2" />
            Choose CSV File
          </Button>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Supported format: Date, Merchant, Amount, Type
          </p>
        </div>
      </Card>

      {/* Manual Input */}
      <Card className="p-6">
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <FileText size={20} />
          Manual Entry
        </h2>
        <div className="space-y-4">
          <Textarea
            placeholder="Enter transactions (one per line):
2024-01-01 Coffee Shop $5.50
2024-01-02 Gas Station $45.00"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            rows={6}
            className="w-full"
          />
          <Button
            onClick={handleManualInput}
            disabled={!manualInput.trim()}
            className="w-full"
          >
            Parse Transactions
          </Button>
        </div>
      </Card>

      {/* Demo Data */}
      <Card className="p-6">
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Database size={20} />
          Demo Datasets
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {getDemoDatasetList().map((dataset) => (
            <Button
              key={dataset.name}
              variant="secondary"
              onClick={() => handleDemoDataLoad(dataset.name)}
              className="h-auto p-4 text-left flex flex-col items-start"
            >
              <div className="font-medium">{dataset.name}</div>
              <div className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                {dataset.description}
              </div>
              <div className="text-xs text-neutral-500 mt-2">
                {dataset.totalTransactions} transactions
              </div>
            </Button>
          ))}
        </div>
      </Card>
    </div>
  );

  const renderAnalysisStep = () => (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="text-2xl font-bold mb-2">Ready to Analyze</h2>
        <p className="text-neutral-600 dark:text-neutral-400">
          {transactions.length} transactions loaded and ready for analysis
        </p>
      </div>

      <Card className="p-6">
        <div className="space-y-4">
          <div className="bg-neutral-100 dark:bg-neutral-800 rounded-lg p-4">
            <h3 className="font-medium mb-2">Transaction Summary</h3>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-neutral-600 dark:text-neutral-400">Total Count:</span>
                <span className="ml-2 font-medium">{transactions.length}</span>
              </div>
              <div>
                <span className="text-neutral-600 dark:text-neutral-400">Date Range:</span>
                <span className="ml-2 font-medium">
                  {transactions.length > 0 && (
                    `${new Date(Math.min(...transactions.map(t => new Date(t.date).getTime()))).toLocaleDateString()} - ${new Date(Math.max(...transactions.map(t => new Date(t.date).getTime()))).toLocaleDateString()}`
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <Button
              onClick={analyzeTransactions}
              disabled={isAnalyzing}
              className="flex-1 h-12"
            >
              {isAnalyzing ? (
                <>
                  <Loader size={20} className="mr-2" />
                  Analyzing...
                </>
              ) : (
                <>
                  <PlayCircle size={20} className="mr-2" />
                  Start Analysis
                </>
              )}
            </Button>
            <Button
              variant="secondary"
              onClick={resetApp}
              className="h-12"
            >
              Reset
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );

  const renderResultsStep = () => {
    if (!analysisResult) return null;

    const confidenceScores = transactions
      .filter(t => t.confidence !== undefined)
      .map(t => t.confidence!);
    
    const highConfidenceAnomalies = analysisResult.anomalies.filter(a => a.confidence >= 80).length;

    return (
      <div className="space-y-6">
        {/* Header with actions */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold">Analysis Complete</h2>
            <p className="text-neutral-600 dark:text-neutral-400">
              {analysisResult.flaggedTransactions} of {analysisResult.totalTransactions} transactions flagged
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={handleExport}>
              <Download size={16} className="mr-2" />
              Export
            </Button>
            <Button variant="secondary" onClick={resetApp}>
              New Analysis
            </Button>
          </div>
        </div>

        {/* Confidence Analysis Cards */}
        {confidenceScores.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ConfidenceDistribution
              scores={confidenceScores}
              title="Transaction Confidence Scores"
            />
            <AnomalyConfidenceCard
              totalAnomalies={analysisResult.anomalies.length}
              highConfidenceCount={highConfidenceAnomalies}
              averageConfidence={Math.round(analysisResult.anomalies.reduce((sum, a) => sum + a.confidence, 0) / analysisResult.anomalies.length) || 0}
            />
          </div>
        )}

        {/* Feedback and Analysis Tabs */}
        <Card>
          <div className="border-b border-neutral-200 dark:border-neutral-700">
            <div className="flex space-x-8 px-6 py-3">
              <button
                onClick={() => setShowFeedbackHistory(false)}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  !showFeedbackHistory
                    ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                    : 'border-transparent text-neutral-500 hover:text-neutral-700 dark:text-neutral-400 dark:hover:text-neutral-300'
                }`}
              >
                Transaction Analysis
              </button>
              <button
                onClick={() => setShowFeedbackHistory(true)}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  showFeedbackHistory
                    ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                    : 'border-transparent text-neutral-500 hover:text-neutral-700 dark:text-neutral-400 dark:hover:text-neutral-300'
                }`}
              >
                Feedback & Learning ({feedbackHistory.length})
              </button>
            </div>
          </div>

          <div className="p-6">
            {!showFeedbackHistory ? (
              <TransactionAnalysisDisplay
                analysisResult={analysisResult}
                transactions={transactions}
                onExplainAnomaly={handleExplainAnomaly}
                onSubmitFeedback={handleSubmitFeedback}
                existingFeedback={feedbackHistory}
                onExportResults={handleExport}
              />
            ) : (
              <div className="space-y-6">
                <FeedbackImpactVisualization
                  feedbackHistory={feedbackHistory}
                  learningMetrics={learningMetrics}
                />
                <FeedbackHistory
                  feedbackHistory={feedbackHistory}
                  transactions={transactions}
                  onViewTransaction={(transactionId) => {
                    // Switch to analysis tab and highlight transaction
                    setShowFeedbackHistory(false);
                    // Could add transaction highlighting logic here
                  }}
                />
              </div>
            )}
          </div>
        </Card>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 transition-colors">
      {/* Header */}
      <header className="bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-[#F48120] rounded-lg flex items-center justify-center">
              <MagnifyingGlass size={20} className="text-white" />
            </div>
            <h1 className="text-xl font-bold">Fintech Anomaly Detector</h1>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleTheme}
            className="rounded-full"
          >
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 py-8">
        {error && (
          <Card className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800">
            <div className="flex items-center gap-2 text-red-800 dark:text-red-400">
              <Warning size={20} />
              <span>{error}</span>
            </div>
          </Card>
        )}

        {currentStep === 'input' && renderInputStep()}
        {currentStep === 'analysis' && renderAnalysisStep()}
        {currentStep === 'results' && renderResultsStep()}
      </main>
    </div>
  );
}