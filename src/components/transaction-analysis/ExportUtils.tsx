/**
 * Export Utilities for Transaction Analysis
 * 
 * Provides various export formats:
 * - CSV export with customizable fields
 * - JSON export for developers
 * - Summary report generation
 */

import type { Transaction, AnomalyFlag, AnalysisResult } from '../../types';

export interface ExportOptions {
  format: 'csv' | 'json' | 'summary';
  includeNormalTransactions?: boolean;
  includeAnomalyDetails?: boolean;
  customFields?: string[];
  filename?: string;
}

export class TransactionExporter {
  private transactions: Transaction[];
  private analysisResult: AnalysisResult;

  constructor(transactions: Transaction[], analysisResult: AnalysisResult) {
    this.transactions = transactions;
    this.analysisResult = analysisResult;
  }

  /**
   * Export transactions in CSV format
   */
  exportCSV(options: ExportOptions = {}): void {
    const {
      includeNormalTransactions = true,
      includeAnomalyDetails = true,
      customFields = [],
      filename
    } = options;

    // Filter transactions if needed
    const filteredTransactions = includeNormalTransactions 
      ? this.transactions 
      : this.transactions.filter(t => t.anomalyFlags && t.anomalyFlags.length > 0);

    // Define headers
    const defaultHeaders = ['Date', 'Merchant', 'Amount', 'Type', 'Description'];
    const anomalyHeaders = includeAnomalyDetails 
      ? ['Anomaly_Types', 'Severity', 'Confidence', 'Anomaly_Count', 'Explanation'] 
      : ['Has_Anomaly'];
    
    const headers = [...defaultHeaders, ...anomalyHeaders, ...customFields];

    // Generate CSV content
    const csvRows = [
      headers.join(','),
      ...filteredTransactions.map(transaction => {
        const baseData = [
          transaction.date,
          `"${transaction.merchant}"`,
          transaction.amount,
          transaction.type,
          `"${transaction.description || ''}"`
        ];

        const anomalyData = includeAnomalyDetails ? [
          `"${transaction.anomalyFlags?.map(f => f.type).join(';') || 'None'}"`,
          `"${transaction.anomalyFlags?.map(f => f.severity).join(';') || 'None'}"`,
          transaction.confidence || 'N/A',
          transaction.anomalyFlags?.length || 0,
          `"${transaction.anomalyFlags?.map(f => f.explanation).join('; ') || 'No anomalies detected'}"`
        ] : [
          transaction.anomalyFlags && transaction.anomalyFlags.length > 0 ? 'Yes' : 'No'
        ];

        const customData = customFields.map(field => {
          // Add logic for custom fields if needed
          return 'N/A';
        });

        return [...baseData, ...anomalyData, ...customData].join(',');
      })
    ];

    this.downloadFile(
      csvRows.join('\n'),
      'text/csv',
      filename || `transaction-analysis-${this.getDateString()}.csv`
    );
  }

  /**
   * Export transactions in JSON format
   */
  exportJSON(options: ExportOptions = {}): void {
    const {
      includeNormalTransactions = true,
      includeAnomalyDetails = true,
      filename
    } = options;

    // Filter transactions if needed
    const filteredTransactions = includeNormalTransactions 
      ? this.transactions 
      : this.transactions.filter(t => t.anomalyFlags && t.anomalyFlags.length > 0);

    const exportData = {
      metadata: {
        exportDate: new Date().toISOString(),
        totalTransactions: this.transactions.length,
        exportedTransactions: filteredTransactions.length,
        analysisDate: this.analysisResult.timestamp,
        includeAnomalyDetails
      },
      analysisResult: this.analysisResult,
      transactions: includeAnomalyDetails 
        ? filteredTransactions 
        : filteredTransactions.map(t => ({
            id: t.id,
            date: t.date,
            merchant: t.merchant,
            amount: t.amount,
            type: t.type,
            description: t.description,
            hasAnomalies: !!(t.anomalyFlags && t.anomalyFlags.length > 0),
            anomalyCount: t.anomalyFlags?.length || 0
          }))
    };

    this.downloadFile(
      JSON.stringify(exportData, null, 2),
      'application/json',
      filename || `transaction-analysis-${this.getDateString()}.json`
    );
  }

  /**
   * Export summary report
   */
  exportSummary(options: ExportOptions = {}): void {
    const { filename } = options;

    const flaggedTransactions = this.transactions.filter(t => t.anomalyFlags && t.anomalyFlags.length > 0);
    const anomalyTypes = this.getAnomalyTypeDistribution();
    const severityDistribution = this.getSeverityDistribution();

    const summary = `TRANSACTION ANALYSIS SUMMARY REPORT
Generated: ${new Date().toLocaleString()}

ANALYSIS OVERVIEW
================
Total Transactions Analyzed: ${this.analysisResult.totalTransactions}
Flagged Transactions: ${this.analysisResult.flaggedTransactions}
Flag Rate: ${((this.analysisResult.flaggedTransactions / this.analysisResult.totalTransactions) * 100).toFixed(2)}%
Total Anomalies Detected: ${this.analysisResult.anomalies.length}

ANOMALY TYPE DISTRIBUTION
========================
${Object.entries(anomalyTypes)
  .map(([type, count]) => `${type.toUpperCase()}: ${count} (${((count / this.analysisResult.anomalies.length) * 100).toFixed(1)}%)`)
  .join('\n')}

SEVERITY DISTRIBUTION
====================
${Object.entries(severityDistribution)
  .map(([severity, count]) => `${severity.toUpperCase()}: ${count} (${((count / this.analysisResult.anomalies.length) * 100).toFixed(1)}%)`)
  .join('\n')}

TOP FLAGGED TRANSACTIONS
=======================
${flaggedTransactions
  .sort((a, b) => (b.confidence || 0) - (a.confidence || 0))
  .slice(0, 10)
  .map((t, i) => `${i + 1}. ${t.date} - ${t.merchant} - $${t.amount} (${t.anomalyFlags?.length} anomalies)`)
  .join('\n')}

ANALYSIS SUMMARY
===============
${this.analysisResult.summary}

RECOMMENDATIONS
==============
${this.generateRecommendations()}
`;

    this.downloadFile(
      summary,
      'text/plain',
      filename || `transaction-summary-${this.getDateString()}.txt`
    );
  }

  /**
   * Get anomaly type distribution
   */
  private getAnomalyTypeDistribution(): Record<string, number> {
    const distribution: Record<string, number> = {};
    
    this.analysisResult.anomalies.forEach(anomaly => {
      distribution[anomaly.type] = (distribution[anomaly.type] || 0) + 1;
    });

    return distribution;
  }

  /**
   * Get severity distribution
   */
  private getSeverityDistribution(): Record<string, number> {
    const distribution: Record<string, number> = {};
    
    this.analysisResult.anomalies.forEach(anomaly => {
      distribution[anomaly.severity] = (distribution[anomaly.severity] || 0) + 1;
    });

    return distribution;
  }

  /**
   * Generate recommendations based on analysis
   */
  private generateRecommendations(): string {
    const flaggedCount = this.analysisResult.flaggedTransactions;
    const totalCount = this.analysisResult.totalTransactions;
    const flagRate = (flaggedCount / totalCount) * 100;

    const recommendations = [];

    if (flagRate > 20) {
      recommendations.push('• High anomaly rate detected. Consider reviewing transaction patterns and merchant verification processes.');
    }

    if (flagRate < 1) {
      recommendations.push('• Very low anomaly rate. Consider reviewing detection sensitivity settings.');
    }

    const highSeverityCount = this.analysisResult.anomalies.filter(a => a.severity === 'high').length;
    if (highSeverityCount > 0) {
      recommendations.push(`• ${highSeverityCount} high-severity anomalies require immediate attention.`);
    }

    const duplicateCount = this.analysisResult.anomalies.filter(a => a.type === 'duplicate').length;
    if (duplicateCount > 3) {
      recommendations.push('• Multiple duplicate transactions detected. Review merchant billing practices.');
    }

    const outlierCount = this.analysisResult.anomalies.filter(a => a.type === 'outlier').length;
    if (outlierCount > totalCount * 0.1) {
      recommendations.push('• High number of amount outliers. Consider reviewing spending patterns.');
    }

    if (recommendations.length === 0) {
      recommendations.push('• Transaction patterns appear normal. Continue regular monitoring.');
    }

    return recommendations.join('\n');
  }

  /**
   * Download file utility
   */
  private downloadFile(content: string, mimeType: string, filename: string): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  /**
   * Get formatted date string for filenames
   */
  private getDateString(): string {
    return new Date().toISOString().split('T')[0];
  }
}

/**
 * Quick export functions for common use cases
 */
export const exportTransactionsAsCSV = (
  transactions: Transaction[], 
  analysisResult: AnalysisResult, 
  options?: Partial<ExportOptions>
): void => {
  const exporter = new TransactionExporter(transactions, analysisResult);
  exporter.exportCSV(options);
};

export const exportAnalysisAsJSON = (
  transactions: Transaction[], 
  analysisResult: AnalysisResult, 
  options?: Partial<ExportOptions>
): void => {
  const exporter = new TransactionExporter(transactions, analysisResult);
  exporter.exportJSON(options);
};

export const exportSummaryReport = (
  transactions: Transaction[], 
  analysisResult: AnalysisResult, 
  options?: Partial<ExportOptions>
): void => {
  const exporter = new TransactionExporter(transactions, analysisResult);
  exporter.exportSummary(options);
};