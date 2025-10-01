/**
 * Confidence Score Visualization Component
 * 
 * Provides detailed confidence score visualization with:
 * - Progress bars with color coding
 * - Confidence distribution charts
 * - Score explanations
 */

import React from 'react';
import { cn } from '@/lib/utils';
import { Card } from '@/components/card/Card';

interface ConfidenceScoreProps {
  score: number;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  showPercentage?: boolean;
  variant?: 'default' | 'compact';
  className?: string;
}

export const ConfidenceScore: React.FC<ConfidenceScoreProps> = ({
  score,
  size = 'md',
  showLabel = true,
  showPercentage = true,
  variant = 'default',
  className
}) => {
  const getScoreColor = (score: number) => {
    if (score >= 80) return 'bg-green-500';
    if (score >= 60) return 'bg-yellow-500';
    if (score >= 40) return 'bg-orange-500';
    return 'bg-red-500';
  };

  const getScoreText = (score: number) => {
    if (score >= 80) return 'High Confidence';
    if (score >= 60) return 'Medium Confidence';
    if (score >= 40) return 'Low Confidence';
    return 'Very Low Confidence';
  };

  const sizeClasses = {
    sm: 'h-1',
    md: 'h-2',
    lg: 'h-3'
  };

  const textSizeClasses = {
    sm: 'text-xs',
    md: 'text-sm',
    lg: 'text-base'
  };

  if (variant === 'compact') {
    return (
      <div className={cn('flex items-center gap-2', className)}>
        <div className={cn('w-12 bg-neutral-200 dark:bg-neutral-700 rounded-full', sizeClasses[size])}>
          <div
            className={cn('rounded-full transition-all', sizeClasses[size], getScoreColor(score))}
            style={{ width: `${score}%` }}
          />
        </div>
        {showPercentage && (
          <span className={cn('font-mono', textSizeClasses[size])}>{score}%</span>
        )}
      </div>
    );
  }

  return (
    <div className={cn('space-y-2', className)}>
      {showLabel && (
        <div className="flex items-center justify-between">
          <span className={cn('font-medium', textSizeClasses[size])}>
            {getScoreText(score)}
          </span>
          {showPercentage && (
            <span className={cn('font-mono', textSizeClasses[size])}>{score}%</span>
          )}
        </div>
      )}
      <div className={cn('w-full bg-neutral-200 dark:bg-neutral-700 rounded-full', sizeClasses[size])}>
        <div
          className={cn('rounded-full transition-all', sizeClasses[size], getScoreColor(score))}
          style={{ width: `${score}%` }}
        />
      </div>
    </div>
  );
};

interface ConfidenceDistributionProps {
  scores: number[];
  title?: string;
  className?: string;
}

export const ConfidenceDistribution: React.FC<ConfidenceDistributionProps> = ({
  scores,
  title = 'Confidence Distribution',
  className
}) => {
  const getDistribution = () => {
    const high = scores.filter(s => s >= 80).length;
    const medium = scores.filter(s => s >= 60 && s < 80).length;
    const low = scores.filter(s => s >= 40 && s < 60).length;
    const veryLow = scores.filter(s => s < 40).length;
    const total = scores.length;

    return [
      { label: 'High (80-100%)', count: high, percentage: total > 0 ? (high / total) * 100 : 0, color: 'bg-green-500' },
      { label: 'Medium (60-79%)', count: medium, percentage: total > 0 ? (medium / total) * 100 : 0, color: 'bg-yellow-500' },
      { label: 'Low (40-59%)', count: low, percentage: total > 0 ? (low / total) * 100 : 0, color: 'bg-orange-500' },
      { label: 'Very Low (0-39%)', count: veryLow, percentage: total > 0 ? (veryLow / total) * 100 : 0, color: 'bg-red-500' }
    ];
  };

  const distribution = getDistribution();
  const averageScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;

  return (
    <Card className={cn('p-4', className)}>
      <h3 className="font-medium mb-4">{title}</h3>
      
      <div className="space-y-3 mb-4">
        {distribution.map((item, index) => (
          <div key={index} className="flex items-center gap-3">
            <div className="w-24 text-sm">{item.label}</div>
            <div className="flex-1">
              <div className="w-full bg-neutral-200 dark:bg-neutral-700 rounded-full h-2">
                <div
                  className={cn('h-2 rounded-full transition-all', item.color)}
                  style={{ width: `${item.percentage}%` }}
                />
              </div>
            </div>
            <div className="w-12 text-sm text-right">{item.count}</div>
          </div>
        ))}
      </div>

      <div className="pt-3 border-t">
        <div className="flex items-center justify-between text-sm">
          <span>Average Confidence:</span>
          <span className="font-mono font-medium">{averageScore}%</span>
        </div>
      </div>
    </Card>
  );
};

interface AnomalyConfidenceCardProps {
  totalAnomalies: number;
  highConfidenceCount: number;
  averageConfidence: number;
  className?: string;
}

export const AnomalyConfidenceCard: React.FC<AnomalyConfidenceCardProps> = ({
  totalAnomalies,
  highConfidenceCount,
  averageConfidence,
  className
}) => {
  const highConfidencePercentage = totalAnomalies > 0 ? (highConfidenceCount / totalAnomalies) * 100 : 0;

  return (
    <Card className={cn('p-4', className)}>
      <h3 className="font-medium mb-4">Anomaly Confidence Analysis</h3>
      
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-sm">Total Anomalies Detected:</span>
          <span className="font-semibold">{totalAnomalies}</span>
        </div>
        
        <div className="flex items-center justify-between">
          <span className="text-sm">High Confidence (≥80%):</span>
          <span className="font-semibold text-green-600">{highConfidenceCount}</span>
        </div>
        
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm">High Confidence Rate:</span>
            <span className="font-mono text-sm">{highConfidencePercentage.toFixed(1)}%</span>
          </div>
          <div className="w-full bg-neutral-200 dark:bg-neutral-700 rounded-full h-2">
            <div
              className="h-2 rounded-full bg-green-500 transition-all"
              style={{ width: `${highConfidencePercentage}%` }}
            />
          </div>
        </div>
        
        <div className="pt-3 border-t">
          <ConfidenceScore
            score={averageConfidence}
            size="sm"
            showLabel={false}
            variant="compact"
          />
          <span className="text-xs text-neutral-600 dark:text-neutral-400">
            Average confidence across all anomalies
          </span>
        </div>
      </div>
    </Card>
  );
};