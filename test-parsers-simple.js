/**
 * Simple Node.js test to verify parsing functionality
 */

import { parseCSVData, parseManualInput } from './src/lib/parsers.js';
import { generateDemoDatasets } from './src/lib/demo-data.js';

console.log('Testing CSV parsing...');

// Test basic CSV parsing
const csvData = `Date,Merchant,Amount,Type
2024-01-01,Starbucks,5.75,Debit
2024-01-02,Shell Gas,45.20,Debit
2024-01-03,Salary,2500.00,Credit`;

try {
  const result = parseCSVData(csvData);
  console.log('✓ CSV parsing successful');
  console.log(`  - Parsed ${result.transactions.length} transactions`);
  console.log(`  - Format detected: ${result.format?.name}`);
  console.log(`  - Errors: ${result.errors.length}`);
  
  if (result.transactions.length === 3) {
    console.log('✓ Correct number of transactions parsed');
  } else {
    console.log('✗ Incorrect number of transactions');
  }
} catch (error) {
  console.log('✗ CSV parsing failed:', error.message);
}

console.log('\nTesting manual input parsing...');

// Test manual input parsing
const manualInput = `2024-01-01 Starbucks $5.75
2024-01-02 Shell Gas Station $45.20 Debit
01/03/2024 Amazon.com 29.99 Credit`;

try {
  const result = parseManualInput(manualInput);
  console.log('✓ Manual input parsing successful');
  console.log(`  - Parsed ${result.data?.length || 0} transactions`);
  console.log(`  - Valid: ${result.isValid}`);
  console.log(`  - Errors: ${result.errors.length}`);
  
  if (result.isValid && result.data?.length === 3) {
    console.log('✓ Correct number of transactions parsed');
  } else {
    console.log('✗ Manual input parsing issues');
  }
} catch (error) {
  console.log('✗ Manual input parsing failed:', error.message);
}

console.log('\nTesting demo data generation...');

try {
  const datasets = generateDemoDatasets();
  console.log('✓ Demo data generation successful');
  console.log(`  - Generated ${Object.keys(datasets).length} datasets`);
  
  Object.entries(datasets).forEach(([name, dataset]) => {
    console.log(`  - ${name}: ${dataset.transactions.length} transactions`);
    
    // Validate first transaction
    const firstTx = dataset.transactions[0];
    if (firstTx && firstTx.id && firstTx.date && firstTx.merchant && firstTx.amount > 0) {
      console.log(`    ✓ Valid transaction structure`);
    } else {
      console.log(`    ✗ Invalid transaction structure`);
    }
  });
} catch (error) {
  console.log('✗ Demo data generation failed:', error.message);
}

console.log('\nAll tests completed!');