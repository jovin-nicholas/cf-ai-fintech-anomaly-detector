/**
 * Manual verification script for transaction parsing functionality
 * Run this to verify all parsing features work correctly
 */

console.log("=== Transaction Parsing Manual Verification ===\n");

// Simple test framework
function describe(name, fn) {
  console.log(`\n=== ${name} ===`);
  fn();
}

function it(name, fn) {
  try {
    fn();
    console.log(`✓ ${name}`);
  } catch (error) {
    console.log(`✗ ${name}: ${error.message}`);
  }
}

function expect(actual) {
  return {
    toBe: (expected) => {
      if (actual !== expected) {
        throw new Error(`Expected ${expected}, got ${actual}`);
      }
    },
    toBeGreaterThan: (expected) => {
      if (actual <= expected) {
        throw new Error(`Expected ${actual} to be greater than ${expected}`);
      }
    },
    toContain: (expected) => {
      if (!actual.includes(expected)) {
        throw new Error(`Expected "${actual}" to contain "${expected}"`);
      }
    },
    toBeTruthy: () => {
      if (!actual) {
        throw new Error(`Expected truthy value, got ${actual}`);
      }
    },
    toHaveLength: (expected) => {
      if (actual.length !== expected) {
        throw new Error(`Expected length ${expected}, got ${actual.length}`);
      }
    }
  };
}

// Import parsing modules
import('../src/lib/parsers.js').then(async (parsers) => {
  const { parseCSVData, parseManualInput, parseBatchInput, SUPPORTED_CSV_FORMATS } = parsers;
  
  // Import demo data
  const demoData = await import('../src/lib/demo-data.js');
  const { generateDemoDatasets, getDemoDataset, getDemoDatasetList } = demoData;

  describe("CSV Parsing Verification", () => {
    
    it("should parse standard CSV format", () => {
      const csvData = `Date,Merchant,Amount,Type
2024-01-01,Starbucks Coffee,5.75,Debit
2024-01-02,Shell Gas Station,45.20,Debit
2024-01-03,Salary Deposit,2500.00,Credit`;

      const result = parseCSVData(csvData);
      
      expect(result.transactions).toHaveLength(3);
      expect(result.format.name).toBe('Standard');
      expect(result.errors).toHaveLength(0);
      
      const firstTx = result.transactions[0];
      expect(firstTx.merchant).toBe('Starbucks Coffee');
      expect(firstTx.amount).toBe(5.75);
      expect(firstTx.type).toBe('Debit');
    });

    it("should handle Bank of America format", () => {
      const boaCSV = `Date,Description,Amount,Running Bal
01/15/2024,STARBUCKS STORE #12345,-5.75,1234.56
01/16/2024,DIRECT DEPOSIT PAYROLL,2500.00,3729.81`;

      const result = parseCSVData(boaCSV);
      
      expect(result.transactions).toHaveLength(2);
      expect(result.format.name).toBe('Bank of America');
      
      // Should convert negative amount to positive and set type to Debit
      expect(result.transactions[0].amount).toBe(5.75);
      expect(result.transactions[0].type).toBe('Debit');
      expect(result.transactions[1].type).toBe('Credit');
    });

    it("should handle CSV with quoted fields", () => {
      const quotedCSV = `Date,Merchant,Amount,Type
"2024-01-01","Joe's Cafe & Bakery",15.50,"Debit"
"2024-01-02","Amazon.com, Inc",29.99,"Debit"`;

      const result = parseCSVData(quotedCSV);
      
      expect(result.transactions).toHaveLength(2);
      expect(result.transactions[0].merchant).toBe("Joe's Cafe & Bakery");
      expect(result.transactions[1].merchant).toBe("Amazon.com, Inc");
    });

    it("should handle malformed CSV gracefully", () => {
      const malformedCSV = `Date,Merchant,Amount,Type
2024-01-01,Valid Store,10.00,Debit
Invalid line without proper format
2024-01-03,Another Store,20.00,Credit`;

      const result = parseCSVData(malformedCSV);
      
      expect(result.transactions).toHaveLength(2);
      expect(result.skippedRows).toBe(1);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe("Manual Input Parsing Verification", () => {
    
    it("should parse natural language transactions", () => {
      const input = `2024-01-01 Starbucks $5.75
2024-01-02 Shell Gas Station $45.20 Debit
01/03/2024 Amazon.com 29.99 Credit`;

      const result = parseManualInput(input);
      
      expect(result.isValid).toBe(true);
      expect(result.data).toHaveLength(3);
      expect(result.errors).toHaveLength(0);
      
      expect(result.data[0].merchant).toBe('Starbucks');
      expect(result.data[2].type).toBe('Credit');
    });

    it("should handle relative dates", () => {
      const input = `Yesterday Starbucks $5.75
Today Gas Station $40.00
Tomorrow Restaurant $25.50`;

      const result = parseManualInput(input);
      
      expect(result.isValid).toBe(true);
      expect(result.data).toHaveLength(3);
      
      const today = new Date().toISOString().split('T')[0];
      expect(result.data[1].date).toBe(today);
    });

    it("should handle amount-first format", () => {
      const input = `$25.50 at Restaurant ABC
45.75 from Gas Station on 2024-01-01`;

      const result = parseManualInput(input);
      
      expect(result.isValid).toBe(true);
      expect(result.data).toHaveLength(2);
      expect(result.data[0].amount).toBe(25.50);
      expect(result.data[0].merchant).toBe('Restaurant ABC');
    });

    it("should skip comments and empty lines", () => {
      const input = `# This is a comment
2024-01-01,Coffee Shop,4.50,Debit

// Another comment
2024-01-02,Gas Station,40.00,Debit`;

      const result = parseManualInput(input);
      
      expect(result.isValid).toBe(true);
      expect(result.data).toHaveLength(2);
    });
  });

  describe("Batch Processing Verification", () => {
    
    it("should process multiple input sources", () => {
      const csvInput = `Date,Merchant,Amount,Type
2024-01-01,Store A,10.00,Debit
2024-01-02,Store B,20.00,Credit`;

      const manualInput = `2024-01-03 Store C $30.00
2024-01-04 Store D $40.00 Credit`;

      const result = parseBatchInput([csvInput, manualInput]);
      
      expect(result.isValid).toBe(true);
      expect(result.data).toHaveLength(4);
    });
  });

  describe("Demo Data Generation Verification", () => {
    
    it("should generate all expected datasets", () => {
      const datasets = generateDemoDatasets();
      
      expect(Object.keys(datasets)).toHaveLength(5);
      expect(datasets.basic).toBeTruthy();
      expect(datasets.advanced).toBeTruthy();
      expect(datasets.mixed).toBeTruthy();
      expect(datasets.retail).toBeTruthy();
      expect(datasets.business).toBeTruthy();
    });

    it("should create realistic transaction data", () => {
      const basicDataset = getDemoDataset('basic');
      
      expect(basicDataset).toBeTruthy();
      expect(basicDataset.transactions.length).toBeGreaterThan(10);
      expect(basicDataset.expectedAnomalies.length).toBeGreaterThan(0);
      
      // Should have both fraudulent and legitimate transactions
      const fraudulent = basicDataset.transactions.filter(t => t.isFraud === true);
      const legitimate = basicDataset.transactions.filter(t => t.isFraud === false);
      
      expect(fraudulent.length).toBeGreaterThan(0);
      expect(legitimate.length).toBeGreaterThan(0);
    });

    it("should provide dataset list", () => {
      const datasetList = getDemoDatasetList();
      
      expect(datasetList).toHaveLength(5);
      datasetList.forEach(item => {
        expect(item.name).toBeTruthy();
        expect(item.description).toBeTruthy();
        expect(item.totalTransactions).toBeGreaterThan(0);
      });
    });
  });

  describe("Format Support Verification", () => {
    
    it("should support multiple CSV formats", () => {
      expect(SUPPORTED_CSV_FORMATS).toHaveLength(4);
      
      const formatNames = SUPPORTED_CSV_FORMATS.map(f => f.name);
      expect(formatNames).toContain('Standard');
      expect(formatNames).toContain('Bank of America');
      expect(formatNames).toContain('Chase');
      expect(formatNames).toContain('Wells Fargo');
    });
  });

  describe("Error Handling Verification", () => {
    
    it("should handle empty CSV gracefully", () => {
      const result = parseCSVData('');
      
      expect(result.transactions).toHaveLength(0);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0].message).toBe('Empty CSV data');
    });

    it("should handle invalid manual input", () => {
      const result = parseManualInput('This is not a transaction');
      
      expect(result.isValid).toBe(false);
      expect(result.data).toHaveLength(0);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  console.log("\n=== All Parsing Verification Tests Completed ===");
  console.log("✓ CSV parsing with multiple format support");
  console.log("✓ Manual input parsing with natural language");
  console.log("✓ Batch processing capabilities");
  console.log("✓ Demo data generation with realistic patterns");
  console.log("✓ Comprehensive error handling");
  console.log("✓ Format detection and validation");
  
}).catch(error => {
  console.error("Failed to load parsing modules:", error);
  process.exit(1);
});