/**
 * Demo dataset with realistic transaction patterns for testing anomaly detection
 * Contains various types of normal and fraudulent transactions
 */

import type { Transaction } from "../types/index.js";
import { generateTransactionId } from "./validation.js";

export interface DemoDataset {
  name: string;
  description: string;
  transactions: Transaction[];
  expectedAnomalies: {
    type: string;
    count: number;
    description: string;
  }[];
  totalTransactions: number;
}

/**
 * Generate realistic demo datasets with known anomaly patterns
 */
export function generateDemoDatasets(): Record<string, DemoDataset> {
  return {
    basic: generateBasicDataset(),
    advanced: generateAdvancedDataset(),
    mixed: generateMixedDataset(),
    retail: generateRetailDataset(),
    business: generateBusinessDataset(),
    travel: generateTravelDataset(),
    ecommerce: generateEcommerceDataset(),
    subscription: generateSubscriptionDataset()
  };
}

/**
 * Basic fraud examples - simple patterns for demonstration
 */
function generateBasicDataset(): DemoDataset {
  const baseDate = new Date('2024-01-01');
  const transactions: Transaction[] = [];
  
  // Normal transactions
  const normalTransactions = [
    { merchant: "Starbucks Coffee", amount: 5.75, type: "Debit" as const, days: 1 },
    { merchant: "Shell Gas Station", amount: 45.20, type: "Debit" as const, days: 2 },
    { merchant: "Grocery Store", amount: 87.43, type: "Debit" as const, days: 3 },
    { merchant: "Netflix", amount: 15.99, type: "Debit" as const, days: 5 },
    { merchant: "Amazon.com", amount: 29.99, type: "Debit" as const, days: 7 },
    { merchant: "Local Restaurant", amount: 32.50, type: "Debit" as const, days: 8 },
    { merchant: "Pharmacy", amount: 12.85, type: "Debit" as const, days: 10 },
    { merchant: "Gas Station", amount: 38.90, type: "Debit" as const, days: 12 },
    { merchant: "Salary Deposit", amount: 2500.00, type: "Credit" as const, days: 15 },
    { merchant: "Grocery Store", amount: 95.67, type: "Debit" as const, days: 16 },
    { merchant: "Coffee Shop", amount: 4.25, type: "Debit" as const, days: 17 },
    { merchant: "Online Store", amount: 67.89, type: "Debit" as const, days: 18 },
    { merchant: "Utility Bill", amount: 125.00, type: "Debit" as const, days: 20 },
    { merchant: "Restaurant", amount: 45.60, type: "Debit" as const, days: 22 }
  ];
  
  // Add normal transactions
  normalTransactions.forEach(tx => {
    const date = new Date(baseDate);
    date.setDate(date.getDate() + tx.days);
    
    transactions.push({
      id: generateTransactionId(),
      date: date.toISOString().split('T')[0],
      merchant: tx.merchant,
      amount: tx.amount,
      type: tx.type,
      isFraud: false
    });
  });
  
  // Add duplicate charges (fraud pattern)
  const duplicateBase = {
    merchant: "Online Subscription",
    amount: 19.99,
    type: "Debit" as const
  };
  
  // Same day duplicates
  const duplicateDate = new Date(baseDate);
  duplicateDate.setDate(duplicateDate.getDate() + 25);
  const duplicateDateStr = duplicateDate.toISOString().split('T')[0];
  
  transactions.push({
    id: generateTransactionId(),
    date: duplicateDateStr,
    merchant: duplicateBase.merchant,
    amount: duplicateBase.amount,
    type: duplicateBase.type,
    isFraud: false // First charge is legitimate
  });
  
  transactions.push({
    id: generateTransactionId(),
    date: duplicateDateStr,
    merchant: duplicateBase.merchant,
    amount: duplicateBase.amount,
    type: duplicateBase.type,
    isFraud: true // Duplicate charge is fraud
  });
  
  // Add outlier amounts (fraud pattern)
  const outlierDate = new Date(baseDate);
  outlierDate.setDate(outlierDate.getDate() + 28);
  
  transactions.push({
    id: generateTransactionId(),
    date: outlierDate.toISOString().split('T')[0],
    merchant: "Luxury Store",
    amount: 2500.00, // Unusually high amount
    type: "Debit",
    isFraud: true,
    description: "Suspicious high-value purchase"
  });
  
  return {
    name: "Basic Fraud Examples",
    description: "Simple dataset perfect for first-time users. Contains 17 everyday transactions with 2 clear fraud patterns: duplicate charges and suspicious high-value purchases. Ideal for understanding basic anomaly detection.",
    transactions,
    expectedAnomalies: [
      {
        type: "duplicate",
        count: 1,
        description: "Duplicate subscription charge on same day - classic billing error pattern"
      },
      {
        type: "outlier",
        count: 1,
        description: "Unusually high purchase amount ($2,500) - potential fraud or account compromise"
      }
    ],
    totalTransactions: transactions.length
  };
}

/**
 * Advanced patterns - complex fraud scenarios
 */
function generateAdvancedDataset(): DemoDataset {
  const baseDate = new Date('2024-02-01');
  const transactions: Transaction[] = [];
  
  // Normal spending pattern for a business professional
  const normalPattern = [
    // Regular coffee purchases
    { merchant: "Downtown Coffee", amount: 4.50, days: [1, 3, 5, 8, 10, 12, 15, 17, 19, 22] },
    // Gas station visits
    { merchant: "BP Gas Station", amount: 42.30, days: [2, 9, 16, 23] },
    // Lunch expenses
    { merchant: "Business Lunch", amount: 25.75, days: [4, 11, 18, 25] },
    // Grocery shopping
    { merchant: "Whole Foods", amount: 125.60, days: [6, 13, 20, 27] },
    // Utilities
    { merchant: "Electric Company", amount: 89.45, days: [7] },
    { merchant: "Internet Service", amount: 79.99, days: [7] },
    // Salary
    { merchant: "Employer Direct Deposit", amount: 3200.00, days: [15, 30], type: "Credit" as const }
  ];
  
  // Generate normal transactions
  normalPattern.forEach(pattern => {
    pattern.days.forEach(day => {
      const date = new Date(baseDate);
      date.setDate(date.getDate() + day);
      
      transactions.push({
        id: generateTransactionId(),
        date: date.toISOString().split('T')[0],
        merchant: pattern.merchant,
        amount: pattern.amount,
        type: (pattern as any).type || "Debit",
        isFraud: false
      });
    });
  });
  
  // Fraud Pattern 1: Card skimming - multiple small transactions at gas stations
  const skimmingDates = [14, 14, 14]; // Same day, multiple transactions
  skimmingDates.forEach((day, index) => {
    const date = new Date(baseDate);
    date.setDate(date.getDate() + day);
    date.setHours(date.getHours() + index); // Different times same day
    
    transactions.push({
      id: generateTransactionId(),
      date: date.toISOString().split('T')[0],
      merchant: `Gas Station ${index + 1}`,
      amount: 1.00, // Small test amounts
      type: "Debit",
      isFraud: true,
      description: "Suspicious small amount at gas station"
    });
  });
  
  // Fraud Pattern 2: Geographic anomaly - transactions in different cities
  const geoAnomalyDate = new Date(baseDate);
  geoAnomalyDate.setDate(geoAnomalyDate.getDate() + 21);
  
  transactions.push({
    id: generateTransactionId(),
    date: geoAnomalyDate.toISOString().split('T')[0],
    merchant: "NYC Electronics Store",
    amount: 899.99,
    type: "Debit",
    isFraud: true,
    description: "Purchase in different geographic location"
  });
  
  // Fraud Pattern 3: Timing anomaly - late night transactions
  const timingAnomalyDate = new Date(baseDate);
  timingAnomalyDate.setDate(timingAnomalyDate.getDate() + 24);
  
  transactions.push({
    id: generateTransactionId(),
    date: timingAnomalyDate.toISOString().split('T')[0],
    merchant: "24/7 Convenience Store",
    amount: 156.78,
    type: "Debit",
    isFraud: true,
    description: "Unusual time of purchase (3:00 AM)"
  });
  
  // Fraud Pattern 4: Merchant category anomaly
  const categoryAnomalyDate = new Date(baseDate);
  categoryAnomalyDate.setDate(categoryAnomalyDate.getDate() + 26);
  
  transactions.push({
    id: generateTransactionId(),
    date: categoryAnomalyDate.toISOString().split('T')[0],
    merchant: "Jewelry Store Premium",
    amount: 1250.00,
    type: "Debit",
    isFraud: true,
    description: "Unusual merchant category for user profile"
  });
  
  return {
    name: "Complex Fraud Patterns",
    description: "Advanced dataset with geographic, timing, and behavioral anomalies",
    transactions,
    expectedAnomalies: [
      {
        type: "timing",
        count: 3,
        description: "Multiple transactions at gas stations on same day"
      },
      {
        type: "merchant",
        count: 2,
        description: "Transactions at unusual merchant categories"
      },
      {
        type: "amount",
        count: 1,
        description: "High-value purchase outside normal pattern"
      }
    ],
    totalTransactions: transactions.length
  };
}

/**
 * Mixed dataset - combination of various patterns
 */
function generateMixedDataset(): DemoDataset {
  const baseDate = new Date('2024-03-01');
  const transactions: Transaction[] = [];
  
  // Simulate 3 months of transactions for a small business
  const businessTransactions = [
    // Regular business expenses
    { merchant: "Office Supplies Inc", amount: 245.67, frequency: 7 },
    { merchant: "Business Internet", amount: 129.99, frequency: 30 },
    { merchant: "Cloud Services", amount: 89.00, frequency: 30 },
    { merchant: "Coffee Meetings", amount: 15.50, frequency: 3 },
    { merchant: "Client Lunch", amount: 85.30, frequency: 14 },
    { merchant: "Fuel Expenses", amount: 65.40, frequency: 5 },
    
    // Income
    { merchant: "Client Payment", amount: 2500.00, frequency: 15, type: "Credit" as const },
    { merchant: "Consulting Fee", amount: 1200.00, frequency: 20, type: "Credit" as const }
  ];
  
  // Generate 90 days of normal business activity
  for (let day = 0; day < 90; day++) {
    businessTransactions.forEach(pattern => {
      if (day % pattern.frequency === 0) {
        const date = new Date(baseDate);
        date.setDate(date.getDate() + day);
        
        // Add some variance to amounts
        const variance = 0.1; // 10% variance
        const amount = pattern.amount * (1 + (Math.random() - 0.5) * variance);
        
        transactions.push({
          id: generateTransactionId(),
          date: date.toISOString().split('T')[0],
          merchant: pattern.merchant,
          amount: Math.round(amount * 100) / 100,
          type: (pattern as any).type || "Debit",
          isFraud: false
        });
      }
    });
  }
  
  // Add various fraud patterns throughout the period
  
  // 1. Account takeover - sudden change in spending pattern
  const takeoverDate = new Date(baseDate);
  takeoverDate.setDate(takeoverDate.getDate() + 45);
  
  const takeoverTransactions = [
    { merchant: "Gaming Store", amount: 299.99 },
    { merchant: "Electronics Retailer", amount: 1299.99 },
    { merchant: "Online Marketplace", amount: 599.99 },
    { merchant: "Luxury Brand", amount: 899.99 }
  ];
  
  takeoverTransactions.forEach((tx, index) => {
    const date = new Date(takeoverDate);
    date.setDate(date.getDate() + index);
    
    transactions.push({
      id: generateTransactionId(),
      date: date.toISOString().split('T')[0],
      merchant: tx.merchant,
      amount: tx.amount,
      type: "Debit",
      isFraud: true,
      description: "Account takeover - unusual spending pattern"
    });
  });
  
  // 2. Duplicate billing fraud
  const duplicateDate = new Date(baseDate);
  duplicateDate.setDate(duplicateDate.getDate() + 60);
  
  transactions.push({
    id: generateTransactionId(),
    date: duplicateDate.toISOString().split('T')[0],
    merchant: "Software License",
    amount: 199.99,
    type: "Debit",
    isFraud: false
  });
  
  transactions.push({
    id: generateTransactionId(),
    date: duplicateDate.toISOString().split('T')[0],
    merchant: "Software License",
    amount: 199.99,
    type: "Debit",
    isFraud: true,
    description: "Duplicate billing"
  });
  
  // 3. Micro-transaction testing
  const microDate = new Date(baseDate);
  microDate.setDate(microDate.getDate() + 75);
  
  for (let i = 0; i < 5; i++) {
    transactions.push({
      id: generateTransactionId(),
      date: microDate.toISOString().split('T')[0],
      merchant: `Test Merchant ${i + 1}`,
      amount: 0.01,
      type: "Debit",
      isFraud: true,
      description: "Micro-transaction testing for card validation"
    });
  }
  
  return {
    name: "Real-world Business Simulation",
    description: "90-day business transaction history with multiple fraud scenarios",
    transactions,
    expectedAnomalies: [
      {
        type: "duplicate",
        count: 1,
        description: "Duplicate software license billing"
      },
      {
        type: "amount",
        count: 4,
        description: "Account takeover with unusual high-value purchases"
      },
      {
        type: "merchant",
        count: 5,
        description: "Micro-transactions for card testing"
      }
    ],
    totalTransactions: transactions.length
  };
}

/**
 * Retail-focused dataset
 */
function generateRetailDataset(): DemoDataset {
  const baseDate = new Date('2024-04-01');
  const transactions: Transaction[] = [];
  
  // Normal retail customer pattern
  const retailPattern = [
    { merchant: "Target", amount: 67.89, days: [2, 16, 30] },
    { merchant: "Walmart", amount: 45.23, days: [5, 19] },
    { merchant: "Amazon", amount: 29.99, days: [1, 8, 15, 22, 29] },
    { merchant: "Best Buy", amount: 199.99, days: [10] },
    { merchant: "Home Depot", amount: 87.65, days: [12, 26] },
    { merchant: "Starbucks", amount: 5.75, days: [3, 6, 9, 13, 17, 20, 24, 27] },
    { merchant: "McDonald's", amount: 8.50, days: [4, 11, 18, 25] }
  ];
  
  retailPattern.forEach(pattern => {
    pattern.days.forEach(day => {
      const date = new Date(baseDate);
      date.setDate(date.getDate() + day);
      
      transactions.push({
        id: generateTransactionId(),
        date: date.toISOString().split('T')[0],
        merchant: pattern.merchant,
        amount: pattern.amount,
        type: "Debit",
        isFraud: false
      });
    });
  });
  
  // Retail fraud: Return fraud
  const returnFraudDate = new Date(baseDate);
  returnFraudDate.setDate(returnFraudDate.getDate() + 14);
  
  transactions.push({
    id: generateTransactionId(),
    date: returnFraudDate.toISOString().split('T')[0],
    merchant: "Electronics Store",
    amount: 599.99,
    type: "Debit",
    isFraud: false,
    description: "Original purchase"
  });
  
  const returnDate = new Date(returnFraudDate);
  returnDate.setDate(returnDate.getDate() + 1);
  
  transactions.push({
    id: generateTransactionId(),
    date: returnDate.toISOString().split('T')[0],
    merchant: "Electronics Store",
    amount: 599.99,
    type: "Credit",
    isFraud: false,
    description: "Return processed"
  });
  
  // Fraudulent re-purchase with different card
  const fraudPurchaseDate = new Date(returnDate);
  fraudPurchaseDate.setDate(fraudPurchaseDate.getDate() + 1);
  
  transactions.push({
    id: generateTransactionId(),
    date: fraudPurchaseDate.toISOString().split('T')[0],
    merchant: "Electronics Store",
    amount: 599.99,
    type: "Debit",
    isFraud: true,
    description: "Fraudulent re-purchase after return"
  });
  
  return {
    name: "Retail Customer Profile",
    description: "Typical retail customer with return fraud scenario",
    transactions,
    expectedAnomalies: [
      {
        type: "timing",
        count: 1,
        description: "Suspicious return and re-purchase pattern"
      }
    ],
    totalTransactions: transactions.length
  };
}

/**
 * Business expense dataset
 */
function generateBusinessDataset(): DemoDataset {
  const baseDate = new Date('2024-05-01');
  const transactions: Transaction[] = [];
  
  // Business expense patterns
  const businessExpenses = [
    { merchant: "AWS Cloud Services", amount: 234.56, frequency: 30 },
    { merchant: "Microsoft Office", amount: 12.99, frequency: 30 },
    { merchant: "Zoom Pro", amount: 14.99, frequency: 30 },
    { merchant: "Business Travel", amount: 456.78, frequency: 60 },
    { merchant: "Hotel Expenses", amount: 189.00, frequency: 45 },
    { merchant: "Client Dinner", amount: 125.50, frequency: 14 },
    { merchant: "Office Rent", amount: 1200.00, frequency: 30 },
    { merchant: "Business Insurance", amount: 89.99, frequency: 30 }
  ];
  
  // Generate 60 days of business expenses
  for (let day = 0; day < 60; day++) {
    businessExpenses.forEach(expense => {
      if (day % expense.frequency === 0) {
        const date = new Date(baseDate);
        date.setDate(date.getDate() + day);
        
        transactions.push({
          id: generateTransactionId(),
          date: date.toISOString().split('T')[0],
          merchant: expense.merchant,
          amount: expense.amount,
          type: "Debit",
          isFraud: false,
          category: "Business Expense"
        });
      }
    });
  }
  
  // Business fraud: Expense report fraud
  const expenseFraudDate = new Date(baseDate);
  expenseFraudDate.setDate(expenseFraudDate.getDate() + 35);
  
  const fraudulentExpenses = [
    { merchant: "Fake Conference", amount: 899.99 },
    { merchant: "Non-existent Hotel", amount: 299.99 },
    { merchant: "Personal Dinner", amount: 156.78 }
  ];
  
  fraudulentExpenses.forEach((expense, index) => {
    const date = new Date(expenseFraudDate);
    date.setDate(date.getDate() + index);
    
    transactions.push({
      id: generateTransactionId(),
      date: date.toISOString().split('T')[0],
      merchant: expense.merchant,
      amount: expense.amount,
      type: "Debit",
      isFraud: true,
      category: "Business Expense",
      description: "Fraudulent expense claim"
    });
  });
  
  return {
    name: "Business Expense Profile",
    description: "Corporate expense account with fraudulent expense claims",
    transactions,
    expectedAnomalies: [
      {
        type: "merchant",
        count: 3,
        description: "Suspicious business expense claims"
      }
    ],
    totalTransactions: transactions.length
  };
}

/**
 * Travel fraud dataset - location-based anomalies
 */
function generateTravelDataset(): DemoDataset {
  const baseDate = new Date('2024-04-01');
  const transactions: Transaction[] = [];
  
  // Normal home transactions for 2 weeks
  const homeTransactions = [
    { merchant: "Local Coffee Shop", amount: 4.25, days: [1, 3, 5, 8, 10] },
    { merchant: "Home Depot", amount: 89.99, days: [2] },
    { merchant: "Target", amount: 67.43, days: [4] },
    { merchant: "Shell Station", amount: 45.20, days: [6] },
    { merchant: "Whole Foods", amount: 123.45, days: [7] },
    { merchant: "Netflix", amount: 15.99, days: [9] },
    { merchant: "Starbucks", amount: 6.75, days: [11, 13] },
    { merchant: "Local Restaurant", amount: 42.30, days: [12] }
  ];
  
  homeTransactions.forEach(tx => {
    tx.days.forEach(day => {
      const date = new Date(baseDate);
      date.setDate(date.getDate() + day);
      
      transactions.push({
        id: generateTransactionId(),
        date: date.toISOString().split('T')[0],
        merchant: tx.merchant,
        amount: tx.amount,
        type: "Debit",
        isFraud: false
      });
    });
  });
  
  // Travel period (suspicious foreign transactions)
  const travelDate = new Date(baseDate);
  travelDate.setDate(travelDate.getDate() + 15);
  
  const suspiciousTravel = [
    { merchant: "ATM WITHDRAWAL MOSCOW", amount: 500, hours: 2 },
    { merchant: "LUXURY GOODS PARIS", amount: 3500, hours: 8 },
    { merchant: "CASINO MACAU", amount: 1000, hours: 12 },
    { merchant: "JEWELRY STORE DUBAI", amount: 2800, hours: 18 }
  ];
  
  suspiciousTravel.forEach(tx => {
    const date = new Date(travelDate);
    date.setHours(date.getHours() + tx.hours);
    
    transactions.push({
      id: generateTransactionId(),
      date: date.toISOString().split('T')[0],
      merchant: tx.merchant,
      amount: tx.amount,
      type: "Debit",
      isFraud: true,
      description: "Suspicious foreign transaction"
    });
  });
  
  return {
    name: "Travel Fraud Patterns",
    description: "Dataset showing location-based fraud detection. Features normal home spending followed by suspicious foreign transactions in multiple countries within 24 hours - impossible travel patterns.",
    transactions,
    expectedAnomalies: [
      {
        type: "location",
        count: 4,
        description: "Impossible travel pattern - transactions in multiple countries within hours"
      },
      {
        type: "amount",
        count: 3,
        description: "Unusually high luxury purchases during travel period"
      }
    ],
    totalTransactions: transactions.length
  };
}

/**
 * E-commerce fraud dataset - online shopping patterns
 */
function generateEcommerceDataset(): DemoDataset {
  const baseDate = new Date('2024-05-01');
  const transactions: Transaction[] = [];
  
  // Normal online shopping pattern
  const normalEcommerce = [
    { merchant: "Amazon.com", amount: 29.99, days: [1] },
    { merchant: "eBay", amount: 45.00, days: [3] },
    { merchant: "Best Buy", amount: 199.99, days: [5] },
    { merchant: "Target.com", amount: 67.89, days: [8] },
    { merchant: "Walmart.com", amount: 34.56, days: [10] },
    { merchant: "Apple Store", amount: 99.99, days: [12] },
    { merchant: "Netflix", amount: 15.99, days: [14] },
    { merchant: "Spotify", amount: 9.99, days: [16] }
  ];
  
  normalEcommerce.forEach(tx => {
    const date = new Date(baseDate);
    date.setDate(date.getDate() + tx.days[0]);
    
    transactions.push({
      id: generateTransactionId(),
      date: date.toISOString().split('T')[0],
      merchant: tx.merchant,
      amount: tx.amount,
      type: "Debit",
      isFraud: false
    });
  });
  
  // Rapid-fire suspicious purchases (card testing)
  const cardTestingDate = new Date(baseDate);
  cardTestingDate.setDate(cardTestingDate.getDate() + 18);
  
  const cardTesting = [
    { merchant: "UNKNOWN MERCHANT 1", amount: 1.00, minutes: 0 },
    { merchant: "UNKNOWN MERCHANT 2", amount: 1.50, minutes: 2 },
    { merchant: "UNKNOWN MERCHANT 3", amount: 2.00, minutes: 4 },
    { merchant: "HIGH VALUE ELECTRONICS", amount: 1299.99, minutes: 10 },
    { merchant: "LUXURY GOODS ONLINE", amount: 899.99, minutes: 12 },
    { merchant: "CRYPTO EXCHANGE", amount: 5000.00, minutes: 15 }
  ];
  
  cardTesting.forEach(tx => {
    const date = new Date(cardTestingDate);
    date.setMinutes(date.getMinutes() + tx.minutes);
    
    transactions.push({
      id: generateTransactionId(),
      date: date.toISOString().split('T')[0],
      merchant: tx.merchant,
      amount: tx.amount,
      type: "Debit",
      isFraud: true,
      description: "Card testing followed by high-value purchases"
    });
  });
  
  return {
    name: "E-commerce Fraud Patterns",
    description: "Advanced online fraud detection featuring card testing patterns. Shows normal e-commerce behavior followed by rapid small transactions (testing stolen cards) and then high-value purchases.",
    transactions,
    expectedAnomalies: [
      {
        type: "velocity",
        count: 6,
        description: "Rapid transaction velocity - multiple purchases within minutes"
      },
      {
        type: "testing",
        count: 3,
        description: "Card testing pattern - small amounts followed by large purchases"
      }
    ],
    totalTransactions: transactions.length
  };
}

/**
 * Subscription fraud dataset - recurring payment anomalies
 */
function generateSubscriptionDataset(): DemoDataset {
  const baseDate = new Date('2024-06-01');
  const transactions: Transaction[] = [];
  
  // Legitimate recurring subscriptions
  const subscriptions = [
    { merchant: "Netflix", amount: 15.99, dayOfMonth: 1 },
    { merchant: "Spotify", amount: 9.99, dayOfMonth: 5 },
    { merchant: "Adobe Creative", amount: 52.99, dayOfMonth: 10 },
    { merchant: "Amazon Prime", amount: 14.99, dayOfMonth: 15 },
    { merchant: "Gym Membership", amount: 29.99, dayOfMonth: 20 }
  ];
  
  // Generate 3 months of legitimate subscriptions
  for (let month = 0; month < 3; month++) {
    subscriptions.forEach(sub => {
      const date = new Date(baseDate);
      date.setMonth(date.getMonth() + month);
      date.setDate(sub.dayOfMonth);
      
      transactions.push({
        id: generateTransactionId(),
        date: date.toISOString().split('T')[0],
        merchant: sub.merchant,
        amount: sub.amount,
        type: "Debit",
        isFraud: false
      });
    });
  }
  
  // Fraudulent subscription abuse
  const fraudDate = new Date(baseDate);
  fraudDate.setDate(fraudDate.getDate() + 75); // After normal pattern
  
  const fraudulentSubs = [
    { merchant: "PREMIUM STREAMING PLUS", amount: 49.99, hours: 0 },
    { merchant: "PREMIUM STREAMING PLUS", amount: 49.99, hours: 1 }, // Duplicate
    { merchant: "UNKNOWN SUBSCRIPTION SVC", amount: 19.99, hours: 2 },
    { merchant: "FAKE PREMIUM ACCOUNT", amount: 99.99, hours: 3 },
    { merchant: "SUSPICIOUS MONTHLY FEE", amount: 29.99, hours: 4 },
    { merchant: "PREMIUM STREAMING PLUS", amount: 49.99, hours: 24 }, // Another duplicate
    { merchant: "TRIAL CONVERSION FEE", amount: 199.99, hours: 25 } // High-value conversion
  ];
  
  fraudulentSubs.forEach(tx => {
    const date = new Date(fraudDate);
    date.setHours(date.getHours() + tx.hours);
    
    transactions.push({
      id: generateTransactionId(),
      date: date.toISOString().split('T')[0],
      merchant: tx.merchant,
      amount: tx.amount,
      type: "Debit",
      isFraud: true,
      description: "Fraudulent subscription activity"
    });
  });
  
  return {
    name: "Subscription Fraud Patterns",
    description: "Subscription-based fraud detection showing normal recurring payments disrupted by fraudulent subscription abuse, duplicate charges, and unauthorized premium upgrades.",
    transactions,
    expectedAnomalies: [
      {
        type: "duplicate",
        count: 3,
        description: "Duplicate subscription charges within 24 hours"
      },
      {
        type: "unknown_merchant",
        count: 4,
        description: "Suspicious new subscription services not in user's normal pattern"
      }
    ],
    totalTransactions: transactions.length
  };
}

/**
 * Get a specific demo dataset by name
 */
export function getDemoDataset(name: string): DemoDataset | null {
  const datasets = generateDemoDatasets();
  return datasets[name] || null;
}

/**
 * Get all available demo dataset names and descriptions
 */
export function getDemoDatasetList(): Array<{ name: string; description: string; totalTransactions: number }> {
  const datasets = generateDemoDatasets();
  return Object.entries(datasets).map(([key, dataset]) => ({
    name: key,
    description: dataset.description,
    totalTransactions: dataset.totalTransactions
  }));
}

/**
 * Generate a random demo dataset for quick testing
 */
export function generateRandomDemoData(transactionCount: number = 50): DemoDataset {
  const merchants = [
    "Coffee Shop", "Gas Station", "Grocery Store", "Restaurant", "Online Store",
    "Pharmacy", "Department Store", "Fast Food", "Electronics", "Bookstore",
    "Movie Theater", "Gym Membership", "Utility Company", "Insurance", "Bank Fee"
  ];
  
  const transactions: Transaction[] = [];
  const baseDate = new Date();
  
  for (let i = 0; i < transactionCount; i++) {
    const daysAgo = Math.floor(Math.random() * 90); // Random day in last 90 days
    const date = new Date(baseDate);
    date.setDate(date.getDate() - daysAgo);
    
    const merchant = merchants[Math.floor(Math.random() * merchants.length)];
    const amount = Math.round((Math.random() * 200 + 5) * 100) / 100; // $5-$205
    const type = Math.random() > 0.9 ? "Credit" : "Debit"; // 10% credits
    
    transactions.push({
      id: generateTransactionId(),
      date: date.toISOString().split('T')[0],
      merchant,
      amount,
      type,
      isFraud: Math.random() < 0.05 // 5% fraud rate
    });
  }
  
  // Sort by date
  transactions.sort((a, b) => a.date.localeCompare(b.date));
  
  return {
    name: "Random Generated",
    description: `Randomly generated ${transactionCount} transactions for testing`,
    transactions,
    expectedAnomalies: [
      {
        type: "random",
        count: Math.floor(transactionCount * 0.05),
        description: "Randomly flagged transactions"
      }
    ],
    totalTransactions: transactions.length
  };
}