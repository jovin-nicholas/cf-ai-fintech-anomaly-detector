/**
 * Feedback impact visualization component for showing accuracy improvements
 */
import React, { useMemo } from 'react';
import { Card } from '../card/Card';
import { TrendingUp, TrendingDown, Minus, Target, Brain, Users } from 'lucide-react';
import type { FeedbackRecord, LearningMetrics } from '../../types';

export interface FeedbackImpactVisualizationProps {
  feedbackHistory: FeedbackRecord[];
  learningMetrics: LearningMetrics;
  className?: string;
}

interface AccuracyTrend {
  period: string;
  accuracy: number;
  totalFeedback: number;
  falsePositiveRate: number;
}

export const FeedbackImpactVisualization: React.FC<FeedbackImpactVisualizationProps> = ({
  feedbackHistory,
  learningMetrics,
  className = ''
}) => {
  // Calculate accuracy trends over time
  const accuracyTrends = useMemo(() => {
    const trends: AccuracyTrend[] = [];
    const sortedFeedback = [...feedbackHistory].sort((a, b) => 
      new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    // Group feedback by weeks for trend analysis
    const weeks = new Map<string, FeedbackRecord[]>();
    sortedFeedback.forEach(feedback => {
      const date = new Date(feedback.timestamp);
      const weekStart = new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay());
      const weekKey = weekStart.toISOString().split('T')[0];
      
      if (!weeks.has(weekKey)) {
        weeks.set(weekKey, []);
      }
      weeks.get(weekKey)!.push(feedback);
    });

    // Calculate metrics for each week
    Array.from(weeks.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .forEach(([weekKey, weekFeedback]) => {
        const totalFeedback = weekFeedback.length;
        if (totalFeedback < 3) return; // Skip weeks with too little data

        const truePositives = weekFeedback.filter(f => f.userFeedback === 'true_positive').length;
        const falsePositives = weekFeedback.filter(f => f.userFeedback === 'false_positive').length;
        const uncertain = weekFeedback.filter(f => f.userFeedback === 'uncertain').length;

        // Calculate accuracy (assuming uncertain feedback as neutral)
        const accuracy = totalFeedback > 0 ? 
          ((truePositives + (uncertain * 0.5)) / totalFeedback) * 100 : 0;
        
        const falsePositiveRate = totalFeedback > 0 ? (falsePositives / totalFeedback) * 100 : 0;

        const weekDate = new Date(weekKey);
        const periodLabel = weekDate.toLocaleDateString('en-US', { 
          month: 'short', 
          day: 'numeric' 
        });

        trends.push({
          period: periodLabel,
          accuracy,
          totalFeedback,
          falsePositiveRate
        });
      });

    return trends.slice(-8); // Show last 8 weeks max
  }, [feedbackHistory]);

  // Calculate improvement metrics
  const improvementMetrics = useMemo(() => {
    if (accuracyTrends.length < 2) {
      return {
        accuracyImprovement: 0,
        falsePositiveReduction: 0,
        trend: 'stable' as const
      };
    }

    const latest = accuracyTrends[accuracyTrends.length - 1];
    const earliest = accuracyTrends[0];

    const accuracyImprovement = latest.accuracy - earliest.accuracy;
    const falsePositiveReduction = earliest.falsePositiveRate - latest.falsePositiveRate;

    let trend: 'improving' | 'declining' | 'stable' = 'stable';
    if (accuracyImprovement > 2) trend = 'improving';
    else if (accuracyImprovement < -2) trend = 'declining';

    return {
      accuracyImprovement,
      falsePositiveReduction,
      trend
    };
  }, [accuracyTrends]);

  const getTrendIcon = (trend: 'improving' | 'declining' | 'stable') => {
    switch (trend) {
      case 'improving':
        return <TrendingUp size={20} className="text-green-600" />;
      case 'declining':
        return <TrendingDown size={20} className="text-red-600" />;
      case 'stable':
        return <Minus size={20} className="text-yellow-600" />;
    }
  };

  const getScoreColor = (score: number, isReduction = false) => {
    if (isReduction) {
      // For reductions, higher is better
      if (score > 5) return 'text-green-600';
      if (score > 0) return 'text-yellow-600';
      return 'text-red-600';
    } else {
      // For improvements, higher is better
      if (score > 5) return 'text-green-600';
      if (score > -5) return 'text-yellow-600';
      return 'text-red-600';
    }
  };

  if (feedbackHistory.length === 0) {
    return (
      <Card className={className}>
        <div className="p-6 text-center">
          <Brain size={48} className="mx-auto text-neutral-400 mb-4" />
          <h3 className="text-lg font-medium mb-2">Learning in Progress</h3>
          <p className="text-neutral-600 dark:text-neutral-400">
            As you provide feedback, we'll show how the system improves over time.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <Card className={className}>
      <div className="p-6">
        <div className="flex items-center gap-2 mb-6">
          <Target className="text-blue-600" size={24} />
          <h3 className="text-lg font-semibold">System Learning Impact</h3>
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="p-4 bg-neutral-50 dark:bg-neutral-800 rounded-lg">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-2xl font-bold">{learningMetrics.accuracy.toFixed(1)}%</div>
                <div className="text-sm text-neutral-600 dark:text-neutral-400">Current Accuracy</div>
              </div>
              <Target className="text-blue-600" size={24} />
            </div>
          </div>

          <div className="p-4 bg-neutral-50 dark:bg-neutral-800 rounded-lg">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-2xl font-bold">{learningMetrics.falsePositiveRate.toFixed(1)}%</div>
                <div className="text-sm text-neutral-600 dark:text-neutral-400">False Positive Rate</div>
              </div>
              <Brain className="text-purple-600" size={24} />
            </div>
          </div>

          <div className="p-4 bg-neutral-50 dark:bg-neutral-800 rounded-lg">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-2xl font-bold">{learningMetrics.totalFeedback}</div>
                <div className="text-sm text-neutral-600 dark:text-neutral-400">Total Feedback</div>
              </div>
              <Users className="text-green-600" size={24} />
            </div>
          </div>
        </div>

        {/* Improvement Trend */}
        {accuracyTrends.length >= 2 && (
          <div className="mb-6">
            <h4 className="font-medium mb-3 flex items-center gap-2">
              {getTrendIcon(improvementMetrics.trend)}
              Learning Trend
            </h4>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 border rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-neutral-600 dark:text-neutral-400">Accuracy Change</span>
                  <span className={`font-medium ${getScoreColor(improvementMetrics.accuracyImprovement)}`}>
                    {improvementMetrics.accuracyImprovement > 0 ? '+' : ''}
                    {improvementMetrics.accuracyImprovement.toFixed(1)}%
                  </span>
                </div>
              </div>
              
              <div className="p-3 border rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-neutral-600 dark:text-neutral-400">False Positive Reduction</span>
                  <span className={`font-medium ${getScoreColor(improvementMetrics.falsePositiveReduction, true)}`}>
                    {improvementMetrics.falsePositiveReduction > 0 ? '-' : '+'}
                    {Math.abs(improvementMetrics.falsePositiveReduction).toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Accuracy Trend Chart */}
        {accuracyTrends.length > 0 && (
          <div>
            <h4 className="font-medium mb-3">Accuracy Over Time</h4>
            <div className="space-y-3">
              {accuracyTrends.map((trend, index) => {
                const maxAccuracy = Math.max(...accuracyTrends.map(t => t.accuracy));
                const width = maxAccuracy > 0 ? (trend.accuracy / maxAccuracy) * 100 : 0;
                
                return (
                  <div key={trend.period} className="flex items-center gap-3">
                    <div className="w-16 text-xs text-neutral-600 dark:text-neutral-400">
                      {trend.period}
                    </div>
                    
                    <div className="flex-1 bg-neutral-200 dark:bg-neutral-700 rounded-full h-4 relative">
                      <div
                        className="bg-gradient-to-r from-blue-500 to-green-500 h-4 rounded-full transition-all"
                        style={{ width: `${width}%` }}
                      />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-xs font-medium text-white">
                          {trend.accuracy.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    
                    <div className="w-12 text-xs text-neutral-600 dark:text-neutral-400 text-right">
                      {trend.totalFeedback} votes
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Learning Insights */}
        <div className="mt-6 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
          <h4 className="font-medium mb-2 text-blue-900 dark:text-blue-100">
            Learning Insights
          </h4>
          <div className="text-sm text-blue-800 dark:text-blue-200 space-y-1">
            {learningMetrics.totalFeedback < 10 && (
              <div>• Provide more feedback to improve detection accuracy</div>
            )}
            {learningMetrics.falsePositiveRate > 20 && (
              <div>• High false positive rate detected - your feedback helps reduce this</div>
            )}
            {improvementMetrics.trend === 'improving' && (
              <div>• Great progress! The system is learning from your feedback</div>
            )}
            {improvementMetrics.trend === 'declining' && (
              <div>• Consider reviewing recent feedback to help the system learn better</div>
            )}
            {learningMetrics.accuracy > 90 && (
              <div>• Excellent accuracy achieved! Your feedback has been very helpful</div>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
};