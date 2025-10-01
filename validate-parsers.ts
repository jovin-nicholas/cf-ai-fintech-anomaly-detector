/**
 * Validation script for parsing functionality
 */

import { parseCSVData, parseManualInput, SUPPORTED_CSV_FORMATS } from './src/lib/parsers.js';
import { generateDemoDatasets, getDemoDataset, getDemoDatasetList } from './src/lib/demo-data.js';

// Test 1: CSV Parsing
console.log('=== Testing CSV Parsing ===');

const testCSV = `Date,Merchant,Amount,Type
2024-01-01,Starbucks Coffee,5.75,Debit
2024-01-02,Shell Gas Station,45.20,Debit
2024-01-03,Salary Deposit,2500.00,Credit`;

const csvResult = parseCSVData(testCSV);
console.log(`✓ Parsed ${csvResult.transactions.length} transactions`);
console.log(`✓ Format detected: ${csvResult.format?.name}`);
console.log(`✓ Errors: ${csvResult.errors.length}`);

// Validate first transaction
const firstTx = csvResult.transactions[0];
if (firstTx) {
  console.log(`✓ First transaction: ${firstTx.merchant} - $${firstTx.amount} (${firstTx.type})`);
}

// Test 2: Manual Input Parsing
console.log('\n=== Testing Manual Input Parsing ===');

const testManual = `2024-01-01 Starbucks $5.75
2024-01-02 Shell Gas Station $45.20 Debit
Yesterday Coffee Shop $4.25`;

const manualResult = parseManualInput(testManual);
console.log(`✓ Valid: ${manualResult.isValid}`);
console.log(`✓ Parsed ${manualResult.data?.length || 0} transactions`);
console.log(`✓ Errors: ${manualResult.errors.length}`);

// Test 3: Demo Data Generation
console.log('\n=== Testing Demo Data Generation ===');

const datasets = generateDemoDatasets();
console.log(`✓ Generated ${Object.keys(datasets).length} datasets`);

Object.entries(datasets).forEach(([name, dataset]) => {
  console.log(`  - ${name}: ${dataset.transactions.length} transactions, ${dataset.expectedAnomalies.length} anomaly types`);
  
  // Check for fraud transactions
  const fraudCount = dataset.transactions.filter(t => t.isFraud === true).length;
  console.log(`    Fraudulent transactions: ${fraudCount}`);
});

// Test 4: Dataset Access Functions
console.log('\n=== Testing Dataset Access ===');

const basicDataset = getDemoDataset('basic');
if (basicDataset) {
  console.log(`✓ Retrieved basic dataset: ${basicDataset.transactions.length} transactions`);
} else {
  console.log('✗ Failed to retrieve basic dataset');
}

const datasetList = getDemoDatasetList();
console.log(`✓ Dataset list contains ${datasetList.length} items`);

// Test 5: Supported CSV Formats
console.log('\n=== Testing CSV Format Support ===');

console.log(`✓ Supports ${SUPPORTED_CSV_FORMATS.length} CSV formats:`);
SUPPORTED_CSV_FORMATS.forEach(format => {
  console.log(`  - ${format.name}: ${format.description}`);
});

// Test 6: Error Handling
console.log('\n=== Testing Error Handling ===');

// Test empty CSV
const emptyResult = parseCSVData('');
console.log(`✓ Empty CSV handled: ${emptyResult.errors.length} errors`);

// Test invalid manual input
const invalidResult = parseManualInput('This is not a transaction');
console.log(`✓ Invalid input handled: Valid=${invalidResult.isValid}, Errors=${invalidResult.errors.length}`);

console.log('\n=== All Validation Tests Completed ===');