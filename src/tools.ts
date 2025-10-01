/**
 * Tool definitions for the AI chat agent
 * Tools can either require human confirmation or execute automatically
 */
import { tool, type ToolSet } from "ai";
import { z } from "zod/v3";

import type { Chat } from "./server";
import { getCurrentAgent } from "agents";
import { scheduleSchema } from "agents/schedule";
import { generateDemoDatasets, getDemoDataset, getDemoDatasetList } from "./lib/demo-data";
import { parseCSVData, parseManualInput } from "./lib/parsers";
import type { Transaction, AnalysisResult } from "./types";

/**
 * Weather information tool that requires human confirmation
 * When invoked, this will present a confirmation dialog to the user
 */
const getWeatherInformation = tool({
  description: "show the weather in a given city to the user",
  inputSchema: z.object({ city: z.string() })
  // Omitting execute function makes this tool require human confirmation
});

/**
 * Local time tool that executes automatically
 * Since it includes an execute function, it will run without user confirmation
 * This is suitable for low-risk operations that don't need oversight
 */
const getLocalTime = tool({
  description: "get the local time for a specified location",
  inputSchema: z.object({ location: z.string() }),
  execute: async ({ location }) => {
    console.log(`Getting local time for ${location}`);
    return "10am";
  }
});

const scheduleTask = tool({
  description: "A tool to schedule a task to be executed at a later time",
  inputSchema: scheduleSchema,
  execute: async ({ when, description }) => {
    // we can now read the agent context from the ALS store
    const { agent } = getCurrentAgent<Chat>();

    function throwError(msg: string): string {
      throw new Error(msg);
    }
    if (when.type === "no-schedule") {
      return "Not a valid schedule input";
    }
    const input =
      when.type === "scheduled"
        ? when.date // scheduled
        : when.type === "delayed"
          ? when.delayInSeconds // delayed
          : when.type === "cron"
            ? when.cron // cron
            : throwError("not a valid schedule input");
    try {
      agent!.schedule(input!, "executeTask", description);
    } catch (error) {
      console.error("error scheduling task", error);
      return `Error scheduling task: ${error}`;
    }
    return `Task scheduled for type "${when.type}" : ${input}`;
  }
});

/**
 * Tool to list all scheduled tasks
 * This executes automatically without requiring human confirmation
 */
const getScheduledTasks = tool({
  description: "List all tasks that have been scheduled",
  inputSchema: z.object({}),
  execute: async () => {
    const { agent } = getCurrentAgent<Chat>();

    try {
      const tasks = agent!.getSchedules();
      if (!tasks || tasks.length === 0) {
        return "No scheduled tasks found.";
      }
      return tasks;
    } catch (error) {
      console.error("Error listing scheduled tasks", error);
      return `Error listing scheduled tasks: ${error}`;
    }
  }
});

/**
 * Tool to cancel a scheduled task by its ID
 * This executes automatically without requiring human confirmation
 */
/**
 * Load demo transaction data for analysis
 * This tool provides sample datasets with known anomaly patterns
 */
const loadDemoData = tool({
  description: "Load demo transaction data for testing anomaly detection",
  inputSchema: z.object({
    datasetName: z.string().optional().describe("Name of the demo dataset (basic, advanced, mixed, retail, business) or 'list' to see available options")
  }),
  execute: async ({ datasetName }) => {
    try {
      if (!datasetName || datasetName === 'list') {
        const datasets = getDemoDatasetList();
        return {
          type: 'dataset_list',
          message: 'Available demo datasets:',
          datasets: datasets.map(d => ({
            name: d.name,
            description: d.description,
            transactionCount: d.totalTransactions
          }))
        };
      }

      const dataset = getDemoDataset(datasetName);
      if (!dataset) {
        return {
          type: 'error',
          message: `Dataset "${datasetName}" not found. Available options: ${getDemoDatasetList().map(d => d.name).join(', ')}`
        };
      }

      return {
        type: 'demo_data_loaded',
        message: `Loaded ${dataset.name}: ${dataset.description}`,
        dataset: {
          name: dataset.name,
          description: dataset.description,
          transactionCount: dataset.transactions.length,
          expectedAnomalies: dataset.expectedAnomalies,
          transactions: dataset.transactions
        }
      };
    } catch (error) {
      return {
        type: 'error',
        message: `Failed to load demo data: ${error}`
      };
    }
  }
});

/**
 * Analyze uploaded transaction data
 * This tool processes CSV data or manual transaction input
 */
const analyzeTransactions = tool({
  description: "Analyze transaction data for anomalies - accepts CSV data or manual transaction entries",
  inputSchema: z.object({
    data: z.string().describe("Transaction data as CSV format or individual transaction lines"),
    analysisType: z.enum(['upload', 'manual', 'demo']).optional().describe("Type of data being analyzed")
  })
  // No execute function - requires human confirmation for data processing
});

const cancelScheduledTask = tool({
  description: "Cancel a scheduled task using its ID",
  inputSchema: z.object({
    taskId: z.string().describe("The ID of the task to cancel")
  }),
  execute: async ({ taskId }) => {
    const { agent } = getCurrentAgent<Chat>();
    try {
      await agent!.cancelSchedule(taskId);
      return `Task ${taskId} has been successfully canceled.`;
    } catch (error) {
      console.error("Error canceling scheduled task", error);
      return `Error canceling task ${taskId}: ${error}`;
    }
  }
});

/**
 * Export all tools for use in the chat agent
 * This satisfies the ToolSet interface required by the AI SDK
 */
export const tools = {
  getWeatherInformation,
  getLocalTime,
  scheduleTask,
  getScheduledTasks,
  cancelScheduledTask,
  loadDemoData,
  analyzeTransactions
} satisfies ToolSet;

/**
 * Implementation of confirmation-required tools
 * This object contains the actual logic for tools that need human approval
 * Each function here corresponds to a tool above that doesn't have an execute function
 */
/**
 * Execution handlers for tools that require human confirmation
 * These functions are called when the user confirms a tool execution
 */
export const executions = {
  getWeatherInformation: async ({
    city
  }: {
    city: string;
  }) => {
    // Mock weather data - replace with real API call
    const weatherData = {
      city,
      temperature: "22°C",
      condition: "Sunny",
      humidity: "65%",
      windSpeed: "10 km/h"
    };
    
    return `Weather in ${city}: ${weatherData.temperature}, ${weatherData.condition}. Humidity: ${weatherData.humidity}, Wind: ${weatherData.windSpeed}`;
  },
  
  analyzeTransactions: async ({
    data,
    analysisType = 'manual'
  }: {
    data: string;
    analysisType?: 'upload' | 'manual' | 'demo';
  }) => {
    try {
      // Parse the transaction data
      let transactions: Transaction[] = [];
      let parseResult;
      
      if (data.includes(',') && data.includes('\n')) {
        // CSV format
        parseResult = parseCSVData(data);
        if (parseResult.success && parseResult.transactions) {
          transactions = parseResult.transactions;
        } else {
          return {
            type: 'parse_error',
            message: `Failed to parse CSV data: ${parseResult.errors?.join(', ') || 'Unknown error'}`,
            suggestions: [
              'Check CSV format: Date,Merchant,Amount,Type',
              'Try loading demo data instead',
              'Enter transactions one line at a time'
            ]
          };
        }
      } else {
        // Manual input format
        parseResult = parseManualInput(data);
        if (parseResult.success && parseResult.transactions) {
          transactions = parseResult.transactions;
        } else {
          return {
            type: 'parse_error',
            message: `Failed to parse transaction data: ${parseResult.errors?.join(', ') || 'Unknown error'}`,
            suggestions: [
              'Use format: "2024-01-01 Coffee Shop $5.50"',
              'Try CSV format with headers',
              'Load demo data for testing'
            ]
          };
        }
      }
      
      if (transactions.length === 0) {
        return {
          type: 'no_data',
          message: 'No valid transactions found in the provided data.',
          suggestions: [
            'Check your data format',
            'Try loading demo data',
            'Enter at least one transaction'
          ]
        };
      }
      
      // For now, return parsed data - actual analysis will be done via API
      return {
        type: 'transactions_parsed',
        message: `Successfully parsed ${transactions.length} transactions. Analysis will be performed next.`,
        transactionCount: transactions.length,
        transactions: transactions.slice(0, 5), // Show first 5 for preview
        analysisType
      };
      
    } catch (error) {
      return {
        type: 'error',
        message: `Error processing transaction data: ${error}`,
        suggestions: [
          'Check your data format',
          'Try using demo data',
          'Contact support if problem persists'
        ]
      };
    }
  }
};
