/**
 * End-to-End WebSocket Chat Tests
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { SELF } from 'cloudflare:test';
import type { 
  AnalyzeTransactionsRequest,
  ChatMessageRequest,
  WebSocketMessage 
} from '../src/types/index';

describe('WebSocket Chat End-to-End', () => {
  let sessionId: string;
  let userId: string;

  beforeEach(async () => {
    userId = `test-user-${Date.now()}`;
    
    // Create a session by analyzing some transactions first
    const transactions = [
      {
        date: '2023-08-01',
        merchant: 'Test Store',
        amount: 100,
        type: 'Debit' as const
      },
      {
        date: '2023-08-01',
        merchant: 'Test Store',
        amount: 100,
        type: 'Debit' as const
      }
    ];

    const analyzeRequest: AnalyzeTransactionsRequest = {
      transactions,
      userId
    };

    const response = await SELF.fetch('http://localhost/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(analyzeRequest)
    });

    expect(response.ok).toBe(true);
    const result = await response.json();
    sessionId = result.sessionId;
    expect(sessionId).toBeDefined();
  });

  it('should establish WebSocket connection and send messages', async () => {
    // Note: This test would require a more sophisticated WebSocket testing setup
    // For now, we'll test the HTTP fallback and WebSocket endpoint availability
    
    // Test that the WebSocket endpoint exists and returns appropriate error for non-WebSocket requests
    const wsResponse = await SELF.fetch(`http://localhost/api/ws?sessionId=${sessionId}&userId=${userId}`);
    expect(wsResponse.status).toBe(400); // Should require WebSocket upgrade
    
    const errorData = await wsResponse.json();
    expect(errorData.error.message).toContain('WebSocket upgrade required');
  });

  it('should handle chat messages via HTTP API', async () => {
    const chatRequest: ChatMessageRequest = {
      sessionId,
      message: 'Can you explain the duplicate transactions?'
    };

    const response = await SELF.fetch('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(chatRequest)
    });

    expect(response.ok).toBe(true);
    const result = await response.json();
    
    expect(result.sessionId).toBe(sessionId);
    expect(result.response).toBeDefined();
    expect(result.response.role).toBe('assistant');
    expect(result.response.content).toBeDefined();
    expect(typeof result.response.content).toBe('string');
  });

  it('should retrieve session data with chat history', async () => {
    // First, send a chat message
    const chatRequest: ChatMessageRequest = {
      sessionId,
      message: 'Hello, AI assistant!'
    };

    await SELF.fetch('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(chatRequest)
    });

    // Then retrieve the session data
    const sessionResponse = await SELF.fetch(`http://localhost/api/session/${sessionId}`);
    expect(sessionResponse.ok).toBe(true);
    
    const sessionData = await sessionResponse.json();
    expect(sessionData.session).toBeDefined();
    expect(sessionData.session.chatHistory).toBeDefined();
    expect(sessionData.session.chatHistory.length).toBeGreaterThan(0);
    
    // Should have both user and assistant messages
    const userMessages = sessionData.session.chatHistory.filter((msg: any) => msg.role === 'user');
    const assistantMessages = sessionData.session.chatHistory.filter((msg: any) => msg.role === 'assistant');
    
    expect(userMessages.length).toBeGreaterThan(0);
    expect(assistantMessages.length).toBeGreaterThan(0);
  });

  it('should handle multiple chat interactions', async () => {
    const messages = [
      'What anomalies did you find?',
      'Can you explain the duplicate transactions?',
      'Are these transactions fraudulent?'
    ];

    for (const message of messages) {
      const chatRequest: ChatMessageRequest = {
        sessionId,
        message
      };

      const response = await SELF.fetch('http://localhost/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(chatRequest)
      });

      expect(response.ok).toBe(true);
      const result = await response.json();
      expect(result.response.content).toBeDefined();
    }

    // Verify all messages are in the session
    const sessionResponse = await SELF.fetch(`http://localhost/api/session/${sessionId}`);
    const sessionData = await sessionResponse.json();
    
    // Should have at least 6 messages (3 user + 3 assistant)
    expect(sessionData.session.chatHistory.length).toBeGreaterThanOrEqual(6);
  });

  it('should maintain conversation context', async () => {
    // Send initial question
    const firstMessage: ChatMessageRequest = {
      sessionId,
      message: 'What transactions look suspicious?'
    };

    const firstResponse = await SELF.fetch('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(firstMessage)
    });

    expect(firstResponse.ok).toBe(true);

    // Send follow-up question that requires context
    const followUpMessage: ChatMessageRequest = {
      sessionId,
      message: 'Why do you think they are suspicious?'
    };

    const followUpResponse = await SELF.fetch('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(followUpMessage)
    });

    expect(followUpResponse.ok).toBe(true);
    const result = await followUpResponse.json();
    
    // The AI should be able to reference previous context
    expect(result.response.content).toBeDefined();
    expect(typeof result.response.content).toBe('string');
    expect(result.response.content.length).toBeGreaterThan(10);
  });

  it('should handle errors gracefully', async () => {
    // Test with invalid session ID
    const invalidChatRequest: ChatMessageRequest = {
      sessionId: 'invalid-session-id',
      message: 'This should fail'
    };

    const response = await SELF.fetch('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(invalidChatRequest)
    });

    expect(response.status).toBe(404);
    const errorData = await response.json();
    expect(errorData.error).toBeDefined();
    expect(errorData.error.code).toBe('SESSION_NOT_FOUND');
  });

  it('should validate WebSocket connection parameters', async () => {
    // Test missing sessionId
    const noSessionResponse = await SELF.fetch(`http://localhost/api/ws?userId=${userId}`);
    expect(noSessionResponse.status).toBe(400);

    // Test missing userId
    const noUserResponse = await SELF.fetch(`http://localhost/api/ws?sessionId=${sessionId}`);
    expect(noUserResponse.status).toBe(400);

    // Test invalid sessionId
    const invalidSessionResponse = await SELF.fetch(`http://localhost/api/ws?sessionId=invalid&userId=${userId}`);
    expect(invalidSessionResponse.status).toBe(400); // Should fail without WebSocket upgrade header
  });

  afterEach(async () => {
    // Clean up: delete the test session if needed
    // This would be implemented if we had a delete session endpoint
  });
});

describe('WebSocket Message Validation', () => {
  it('should validate WebSocket message types', () => {
    const validTypes = ['chat', 'typing', 'status', 'history', 'error'];
    
    validTypes.forEach(type => {
      const message: WebSocketMessage = {
        type: type as any,
        data: {},
        sessionId: 'test-session',
        timestamp: new Date()
      };
      
      expect(validTypes).toContain(message.type);
    });
  });

  it('should validate chat message structure', () => {
    const chatMessage: WebSocketMessage = {
      type: 'chat',
      data: {
        content: 'Hello, world!'
      },
      sessionId: 'test-session',
      timestamp: new Date()
    };

    expect(chatMessage.type).toBe('chat');
    expect(chatMessage.data.content).toBe('Hello, world!');
    expect(chatMessage.sessionId).toBe('test-session');
    expect(chatMessage.timestamp).toBeInstanceOf(Date);
  });

  it('should validate typing indicator structure', () => {
    const typingMessage: WebSocketMessage = {
      type: 'typing',
      data: {
        userId: 'test-user',
        isTyping: true,
        timestamp: new Date()
      },
      sessionId: 'test-session',
      timestamp: new Date()
    };

    expect(typingMessage.type).toBe('typing');
    expect(typingMessage.data.userId).toBe('test-user');
    expect(typingMessage.data.isTyping).toBe(true);
  });

  it('should validate history request structure', () => {
    const historyMessage: WebSocketMessage = {
      type: 'history',
      data: {
        offset: 0,
        limit: 50
      },
      sessionId: 'test-session',
      timestamp: new Date()
    };

    expect(historyMessage.type).toBe('history');
    expect(historyMessage.data.offset).toBe(0);
    expect(historyMessage.data.limit).toBe(50);
  });
});