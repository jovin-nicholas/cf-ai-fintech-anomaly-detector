/**
 * Feedback Buttons Component
 * 
 * Interactive buttons for collecting user feedback on anomaly detection results
 */

import React, { useState } from "react";
import { Button } from "../button/Button";
import { CheckCircle, XCircle, AlertCircle, MessageSquare } from "lucide-react";
import { Modal } from "../modal/Modal";
import { Textarea } from "../textarea/Textarea";
import type { Transaction, AnomalyFlag, FeedbackRecord } from "../../types";

interface FeedbackButtonsProps {
  transaction: Transaction;
  anomalyFlag: AnomalyFlag;
  existingFeedback?: FeedbackRecord;
  onSubmitFeedback: (transactionId: string, feedback: FeedbackRecord["userFeedback"], explanation?: string) => Promise<void>;
}

export const FeedbackButtons: React.FC<FeedbackButtonsProps> = ({
  transaction,
  anomalyFlag,
  existingFeedback,
  onSubmitFeedback
}) => {
  const [showExplanationModal, setShowExplanationModal] = useState(false);
  const [selectedFeedback, setSelectedFeedback] = useState<FeedbackRecord["userFeedback"] | null>(null);
  const [explanation, setExplanation] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFeedbackClick = (feedback: FeedbackRecord["userFeedback"]) => {
    if (existingFeedback) return; // Don't allow changes to existing feedback
    
    setSelectedFeedback(feedback);
    setShowExplanationModal(true);
    setError(null);
  };

  const handleSubmitWithExplanation = async () => {
    if (!selectedFeedback || existingFeedback) return;

    setIsSubmitting(true);
    setError(null);

    try {
      await onSubmitFeedback(
        transaction.id,
        selectedFeedback,
        explanation.trim() || undefined
      );
      setShowExplanationModal(false);
      setExplanation("");
      setSelectedFeedback(null);
    } catch (error) {
      console.error('Failed to submit feedback:', error);
      setError(error instanceof Error ? error.message : 'Failed to submit feedback');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getFeedbackButtonStyle = (
    feedbackType: FeedbackRecord["userFeedback"],
    isExisting: boolean = false
  ) => {
    const baseStyle = "text-sm font-medium transition-all duration-200 disabled:opacity-50";
    
    if (isExisting) {
      // Submitted feedback styling
      switch (feedbackType) {
        case 'true_positive':
          return `${baseStyle} bg-green-100 text-green-700 border-green-200 hover:bg-green-150`;
        case 'false_positive':
          return `${baseStyle} bg-red-100 text-red-700 border-red-200 hover:bg-red-150`;
        case 'uncertain':
          return `${baseStyle} bg-yellow-100 text-yellow-700 border-yellow-200 hover:bg-yellow-150`;
        default:
          return baseStyle;
      }
    }
    
    return `${baseStyle} bg-white border-gray-200 text-gray-700 hover:bg-gray-50`;
  };

  const getFeedbackIcon = (feedbackType: FeedbackRecord["userFeedback"]) => {
    switch (feedbackType) {
      case 'true_positive':
        return <CheckCircle className="w-4 h-4" />;
      case 'false_positive':
        return <XCircle className="w-4 h-4" />;
      case 'uncertain':
        return <AlertCircle className="w-4 h-4" />;
      default:
        return null;
    }
  };

  const getFeedbackText = (feedbackType: FeedbackRecord["userFeedback"]) => {
    switch (feedbackType) {
      case 'true_positive':
        return 'Correct';
      case 'false_positive':
        return 'Wrong';
      case 'uncertain':
        return 'Unsure';
      default:
        return '';
    }
  };

  return (
    <>
      <div className="flex items-center gap-2 mt-3">
        <span className="text-sm text-gray-600 font-medium">Feedback:</span>
        
        {/* True Positive Button */}
        <Button
          variant="secondary"
          size="sm"
          className={getFeedbackButtonStyle('true_positive', existingFeedback?.userFeedback === 'true_positive')}
          onClick={() => handleFeedbackClick('true_positive')}
          disabled={isSubmitting || !!existingFeedback}
        >
          {getFeedbackIcon('true_positive')}
          {getFeedbackText('true_positive')}
          {existingFeedback?.userFeedback === 'true_positive' && ' ✓'}
        </Button>

        {/* False Positive Button */}
        <Button
          variant="secondary"
          size="sm"
          className={getFeedbackButtonStyle('false_positive', existingFeedback?.userFeedback === 'false_positive')}
          onClick={() => handleFeedbackClick('false_positive')}
          disabled={isSubmitting || !!existingFeedback}
        >
          {getFeedbackIcon('false_positive')}
          {getFeedbackText('false_positive')}
          {existingFeedback?.userFeedback === 'false_positive' && ' ✓'}
        </Button>

        {/* Uncertain Button */}
        <Button
          variant="secondary"
          size="sm"
          className={getFeedbackButtonStyle('uncertain', existingFeedback?.userFeedback === 'uncertain')}
          onClick={() => handleFeedbackClick('uncertain')}
          disabled={isSubmitting || !!existingFeedback}
        >
          {getFeedbackIcon('uncertain')}
          {getFeedbackText('uncertain')}
          {existingFeedback?.userFeedback === 'uncertain' && ' ✓'}
        </Button>

        {/* Show explanation button for existing feedback */}
        {existingFeedback && existingFeedback.explanation && (
          <Button
            variant="secondary"
            size="sm"
            className="text-blue-600 hover:text-blue-700"
            onClick={() => {
              setExplanation(existingFeedback.explanation || "");
              setShowExplanationModal(true);
            }}
          >
            <MessageSquare className="w-4 h-4" />
            View Note
          </Button>
        )}
      </div>

      {/* Explanation Modal */}
      <Modal
        isOpen={showExplanationModal}
        onClose={() => setShowExplanationModal(false)}
        clickOutsideToClose={!isSubmitting}
      >
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">
              {existingFeedback ? 'View Feedback' : 'Add Feedback'}
            </h3>
            {!isSubmitting && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowExplanationModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                ×
              </Button>
            )}
          </div>

          <div className="mb-4 p-3 bg-gray-50 rounded-lg">
            <div className="text-sm font-medium text-gray-900 mb-1">
              {transaction.merchant} - ${transaction.amount.toFixed(2)}
            </div>
            <div className="text-xs text-gray-600">
              {transaction.date} • {anomalyFlag.type} anomaly ({anomalyFlag.severity} severity)
            </div>
          </div>

          {selectedFeedback && (
            <div className="mb-4 p-3 bg-blue-50 rounded-lg">
              <div className={`text-sm font-medium ${
                selectedFeedback === 'true_positive' ? 'text-green-600' :
                selectedFeedback === 'false_positive' ? 'text-red-600' :
                'text-yellow-600'
              }`}>
                Your feedback: {getFeedbackText(selectedFeedback)}
              </div>
              <div className="text-xs text-gray-600 mt-1">
                {selectedFeedback === 'true_positive' && 'This anomaly detection was correct'}
                {selectedFeedback === 'false_positive' && 'This anomaly detection was incorrect'}
                {selectedFeedback === 'uncertain' && 'You are unsure about this anomaly detection'}
              </div>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {existingFeedback ? 'Explanation:' : 'Explanation (optional):'}
              </label>
              <Textarea
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder={
                  existingFeedback 
                    ? "No explanation provided" 
                    : "Why do you think this is correct/incorrect? (e.g., 'This is my monthly subscription payment')"
                }
                disabled={!!existingFeedback || isSubmitting}
                className="min-h-[80px]"
              />
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm text-red-600">{error}</p>
              </div>
            )}

            {!existingFeedback && (
              <div className="flex justify-end gap-3">
                <Button
                  variant="secondary"
                  onClick={() => setShowExplanationModal(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSubmitWithExplanation}
                  disabled={isSubmitting || !selectedFeedback}
                >
                  {isSubmitting ? 'Submitting...' : 'Submit Feedback'}
                </Button>
              </div>
            )}
            
            {existingFeedback && (
              <Button
                variant="secondary"
                onClick={() => setShowExplanationModal(false)}
                className="w-full"
              >
                Close
              </Button>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
};