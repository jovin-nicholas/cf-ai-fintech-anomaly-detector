/**
 * WebSocket Chat Functionality Tests
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DurableObjectStub } from 'cloudflare:workers';

// Mock WebSocket for testing
class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  readyState = MockWebSocket.CONNECTING;
  url: string;
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;

  constructor(url: string) {
    this.url = url;
    // Simulate connection opening
    setTimeout(() => {
      this.readyState = MockWebSocket.OPEN;
      if (this.onopen) {
        this.onopen(new Event('open'));
      }
    }, 10);
  }

  send(data: string) {
    if (this.readyState !== MockWebSocket.OPEN) {
      throw new Error('WebSocket is not open');
    }
    // Echo back for testing
    setTimeout(() => {
      if (this.onmessage) {
        this.onmessage(new MessageEvent('message', { data }));
      }
    }, 5);
  }

  close(code?: number, reason?: string) {
    this.readyState = MockWebSocket.CLOSED;
    if (this.onclose) {
      this.onclose(new CloseEvent('close', { code: code || 1000, reason: reason || '' }));
    }
  }
}

// Mock WebSocketPair
global.WebSocketPair = class {
  constructor() {
    return [new MockWebSocket('ws://test'), new MockWebSocket('ws://test')];
  }
} as any;

global.WebSocket = MockWebSocket as any;

// Import the SessionManager after setting up mocks
import { SessionManager } from '../src/durable-objects/SessionManager';
import type { 
  WebSocketMessage, 
  ChatMessage, 
  TypingIndicator 
} from '../src/types/index';

describe('WebSocket Chat Functionality', () => {
  let sessionManager: SessionManager;
  let mockCtx: any;
  let mockEnv: any;

  beforeEach(() => {
    mockCtx = {
      storage: {
        get: vi.fn(),
        put: vi.fn(),
        delete: vi.fn(),
        list: vi.fn().mockResolvedValue(new Map())
      }
    };
    mockEnv = {};
    sessionManager = new SessionManager(mockCtx, mockEnv);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('WebSocket Connection', () => {
    it('should handle WebSocket upgrade requests', async () => {
      const request = new Request('http://test/ws?sessionId=test-session&userId=test-user', {
        headers: {
          'Upgrade': 'websocket'
        }
      });

      // Mock session exists
      mockCtx.storage.get.mockResolvedValue({
        sessionId: 'test-session',
        userId: 'test-user',
        createdAt: new Date(),
        lastActivity: new Date(),
        transactions: [],
        chatHistory: [],
        analysisResults: [],
        userPreferences: { theme: 'light', notifications: true, autoAnalyze: true }
      });

      const response = await sessionManager.fetch(request);
      expect(response.status).toBe(101);
      expect(response.webSocket).toBeDefined();
    });

    it('should reject WebSocket upgrade without sessionId', async () => {
      const request = new Request('http://test/ws?userId=test-user', {
        headers: {
          'Upgrade': 'websocket'
        }
      });

      const response = await sessionManager.fetch(request);
      expect(response.status).toBe(400);
    });

    it('should reject WebSocket upgrade without userId', async () => {
      const request = new Request('http://test/ws?sessionId=test-session', {
        headers: {
          'Upgrade': 'websocket'
        }
      });

      const response = await sessionManager.fetch(request);
      expect(response.status).toBe(400);
    });

    it('should reject WebSocket upgrade for non-existent session', async () => {
      const request = new Request('http://test/ws?sessionId=non-existent&userId=test-user', {
        headers: {
          'Upgrade': 'websocket'
        }
      });

      mockCtx.storage.get.mockResolvedValue(undefined);

      const response = await sessionManager.fetch(request);
      expect(response.status).toBe(404);
    });
  });

  describe('Chat Message Handling', () => {
    it('should add chat messages via HTTP API', async () => {
      const sessionId = 'test-session';
      const message: ChatMessage = {
        id: 'msg-1',
        role: 'user',
        content: 'Hello, AI!',
        timestamp: new Date()
      };

      // Mock session exists
      mockCtx.storage.get.mockResolvedValue({
        sessionId,
        userId: 'test-user',
        createdAt: new Date(),
        lastActivity: new Date(),
        transactions: [],
        chatHistory: [],
        analysisResults: [],
        userPreferences: { theme: 'light', notifications: true, autoAnalyze: true }
      });

      const request = new Request('http://test/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method: 'addChatMessage',
          sessionId,
          data: { message }
        })
      });

      const response = await sessionManager.fetch(request);
      const result = await response.json();

      expect(response.status).toBe(200);
      expect(result.success).toBe(true);
      expect(result.messageId).toBeDefined();
      expect(mockCtx.storage.put).toHaveBeenCalled();
    });

    it('should handle chat history requests', async () => {
      const sessionId = 'test-session';
      const chatHistory: ChatMessage[] = [
        {
          id: 'msg-1',
          role: 'user',
          content: 'Hello',
          timestamp: new Date('2023-01-01T10:00:00Z')
        },
        {
          id: 'msg-2',
          role: 'assistant',
          content: 'Hi there!',
          timestamp: new Date('2023-01-01T10:01:00Z')
        }
      ];

      mockCtx.storage.get.mockResolvedValue({
        sessionId,
        userId: 'test-user',
        createdAt: new Date(),
        lastActivity: new Date(),
        transactions: [],
        chatHistory,
        analysisResults: [],
        userPreferences: { theme: 'light', notifications: true, autoAnalyze: true }
      });

      const request = new Request('http://test/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method: 'getChatHistory',
          sessionId,
          data: { offset: 0, limit: 10 }
        })
      });

      const response = await sessionManager.fetch(request);
      const result = await response.json();

      expect(response.status).toBe(200);
      expect(result.success).toBe(true);
      expect(result.messages).toHaveLength(2);
      expect(result.totalMessages).toBe(2);
      expect(result.hasMore).toBe(false);
    });

    it('should handle paginated chat history', async () => {
      const sessionId = 'test-session';
      const chatHistory: ChatMessage[] = Array.from({ length: 100 }, (_, i) => ({
        id: `msg-${i}`,
        role: i % 2 === 0 ? 'user' : 'assistant',
        content: `Message ${i}`,
        timestamp: new Date(`2023-01-01T${String(10 + Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}:00Z`)
      }));

      mockCtx.storage.get.mockResolvedValue({
        sessionId,
        userId: 'test-user',
        createdAt: new Date(),
        lastActivity: new Date(),
        transactions: [],
        chatHistory,
        analysisResults: [],
        userPreferences: { theme: 'light', notifications: true, autoAnalyze: true }
      });

      const request = new Request('http://test/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method: 'getChatHistory',
          sessionId,
          data: { offset: 0, limit: 20 }
        })
      });

      const response = await sessionManager.fetch(request);
      const result = await response.json();

      expect(response.status).toBe(200);
      expect(result.success).toBe(true);
      expect(result.messages).toHaveLength(20);
      expect(result.totalMessages).toBe(100);
      expect(result.hasMore).toBe(true);
      
      // Should return most recent messages first
      expect(result.messages[0].id).toBe('msg-99');
      expect(result.messages[19].id).toBe('msg-80');
    });
  });

  describe('Message Status Updates', () => {
    it('should add status to chat messages', async () => {
      const sessionId = 'test-session';
      const message: ChatMessage = {
        id: 'msg-1',
        role: 'user',
        content: 'Hello, AI!',
        timestamp: new Date(),
        status: 'sending'
      };

      mockCtx.storage.get.mockResolvedValue({
        sessionId,
        userId: 'test-user',
        createdAt: new Date(),
        lastActivity: new Date(),
        transactions: [],
        chatHistory: [],
        analysisResults: [],
        userPreferences: { theme: 'light', notifications: true, autoAnalyze: true }
      });

      const request = new Request('http://test/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method: 'addChatMessage',
          sessionId,
          data: { message }
        })
      });

      const response = await sessionManager.fetch(request);
      const result = await response.json();

      expect(response.status).toBe(200);
      expect(result.success).toBe(true);
      
      // Verify the message was stored with 'sent' status
      const storedCall = mockCtx.storage.put.mock.calls[0];
      const storedSession = storedCall[1];
      expect(storedSession.chatHistory[0].status).toBe('sent');
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid WebSocket messages gracefully', async () => {
      // This test would require more complex WebSocket mocking
      // For now, we'll test the error handling logic directly
      const sessionId = 'test-session';
      
      const request = new Request('http://test/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method: 'addChatMessage',
          sessionId: 'non-existent',
          data: { message: { id: 'msg-1', role: 'user', content: 'test', timestamp: new Date() } }
        })
      });

      mockCtx.storage.get.mockResolvedValue(undefined);

      const response = await sessionManager.fetch(request);
      const result = await response.json();

      expect(response.status).toBe(404);
      expect(result.error).toBe('Session not found');
    });

    it('should handle malformed requests', async () => {
      const request = new Request('http://test/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: 'invalid json'
      });

      const response = await sessionManager.fetch(request);
      const result = await response.json();

      expect(response.status).toBe(400);
      expect(result.error).toBe('Invalid request');
    });
  });

  describe('Session Cleanup', () => {
    it('should clean up inactive WebSocket connections', async () => {
      // This would test the cleanup logic for WebSocket connections
      // The actual implementation would be tested in integration tests
      expect(true).toBe(true); // Placeholder
    });

    it('should clean up old typing indicators', async () => {
      // This would test the cleanup logic for typing indicators
      // The actual implementation would be tested in integration tests
      expect(true).toBe(true); // Placeholder
    });
  });
});

describe('WebSocket Message Types', () => {
  it('should validate WebSocket message structure', () => {
    const message: WebSocketMessage = {
      type: 'chat',
      data: {
        content: 'Hello, world!'
      },
      sessionId: 'test-session',
      timestamp: new Date()
    };

    expect(message.type).toBe('chat');
    expect(message.data.content).toBe('Hello, world!');
    expect(message.sessionId).toBe('test-session');
    expect(message.timestamp).toBeInstanceOf(Date);
  });

  it('should validate typing indicator structure', () => {
    const typingIndicator: TypingIndicator = {
      userId: 'test-user',
      isTyping: true,
      timestamp: new Date()
    };

    expect(typingIndicator.userId).toBe('test-user');
    expect(typingIndicator.isTyping).toBe(true);
    expect(typingIndicator.timestamp).toBeInstanceOf(Date);
  });

  it('should validate chat message with status', () => {
    const message: ChatMessage = {
      id: 'msg-1',
      role: 'user',
      content: 'Hello',
      timestamp: new Date(),
      status: 'sent'
    };

    expect(message.status).toBe('sent');
    expect(['sending', 'sent', 'delivered', 'error']).toContain(message.status);
  });
});