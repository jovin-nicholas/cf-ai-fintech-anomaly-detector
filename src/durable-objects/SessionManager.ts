/**
 * Session Manager Durable Object
 * Handles session state management, transaction storage, and real-time chat via WebSockets
 */

import { DurableObject } from "cloudflare:workers";
import type {
  SessionData,
  Transaction,
  ChatMessage,
  UserPreferences,
  AnalysisResult,
  WebSocketMessage,
  TypingIndicator,
  MessageStatus,
} from "../types/index.js";

interface SessionManagerRequest {
  method: string;
  sessionId?: string;
  userId?: string;
  data?: any;
}

interface WebSocketConnection {
  webSocket: WebSocket;
  sessionId: string;
  userId: string;
  lastActivity: Date;
}

export class SessionManager extends DurableObject {
  private sessions: Map<string, SessionData> = new Map();
  private webSocketConnections: Map<string, WebSocketConnection> = new Map();
  private typingIndicators: Map<string, TypingIndicator> = new Map();

  constructor(ctx: DurableObjectState, env: any) {
    super(ctx, env);
    this.initializeCleanup();
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    
    // Handle WebSocket upgrade requests
    if (request.headers.get("Upgrade") === "websocket" || url.pathname === "/ws") {
      return this.handleWebSocketUpgrade(request);
    }

    try {
      const body: SessionManagerRequest = await request.json();
      const { method, sessionId, userId, data } = body;

      switch (method) {
        case "createSession":
          return this.handleCreateSession(userId || "anonymous");
        
        case "getSession":
          return this.handleGetSession(sessionId!);
        
        case "updateSession":
          return this.handleUpdateSession(sessionId!, data);
        
        case "addTransaction":
          return this.handleAddTransaction(sessionId!, data.transactions);
        
        case "addChatMessage":
          return this.handleAddChatMessage(sessionId!, data.message);
        
        case "addAnalysisResult":
          return this.handleAddAnalysisResult(sessionId!, data.result);
        
        case "updateUserPreferences":
          return this.handleUpdateUserPreferences(sessionId!, data.preferences);
        
        case "deleteSession":
          return this.handleDeleteSession(sessionId!);
        
        case "listSessions":
          return this.handleListSessions(userId!);

        case "getChatHistory":
          return this.handleGetChatHistory(sessionId!, data?.offset, data?.limit);
        
        default:
          return new Response(JSON.stringify({ error: "Unknown method" }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
          });
      }
    } catch (error) {
      return new Response(JSON.stringify({ 
        error: "Invalid request", 
        details: error instanceof Error ? error.message : "Unknown error" 
      }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }
  }

  private async handleCreateSession(userId: string): Promise<Response> {
    const sessionId = this.generateSessionId();
    const now = new Date();
    
    const sessionData: SessionData = {
      sessionId,
      userId,
      createdAt: now,
      lastActivity: now,
      transactions: [],
      chatHistory: [],
      analysisResults: [],
      userPreferences: {
        theme: "light",
        notifications: true,
        autoAnalyze: true
      }
    };

    this.sessions.set(sessionId, sessionData);
    await this.persistSession(sessionId, sessionData);

    return new Response(JSON.stringify({ 
      success: true, 
      sessionId,
      session: sessionData 
    }), {
      headers: { "Content-Type": "application/json" }
    });
  }

  private async handleGetSession(sessionId: string): Promise<Response> {
    let session = this.sessions.get(sessionId);
    
    if (!session) {
      // Try to load from storage
      session = await this.loadSession(sessionId);
      if (session) {
        this.sessions.set(sessionId, session);
      }
    }

    if (!session) {
      return new Response(JSON.stringify({ 
        error: "Session not found" 
      }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      });
    }

    // Update last activity
    session.lastActivity = new Date();
    await this.persistSession(sessionId, session);

    return new Response(JSON.stringify({ 
      success: true, 
      session 
    }), {
      headers: { "Content-Type": "application/json" }
    });
  }

  private async handleUpdateSession(sessionId: string, updates: Partial<SessionData>): Promise<Response> {
    const session = await this.getSessionInternal(sessionId);
    if (!session) {
      return new Response(JSON.stringify({ 
        error: "Session not found" 
      }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      });
    }

    // Update session data
    Object.assign(session, updates, { lastActivity: new Date() });
    this.sessions.set(sessionId, session);
    await this.persistSession(sessionId, session);

    return new Response(JSON.stringify({ 
      success: true, 
      session 
    }), {
      headers: { "Content-Type": "application/json" }
    });
  }

  private async handleAddTransaction(sessionId: string, transactions: Transaction[]): Promise<Response> {
    const session = await this.getSessionInternal(sessionId);
    if (!session) {
      return new Response(JSON.stringify({ 
        error: "Session not found" 
      }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      });
    }

    // Add transactions with generated IDs if not present
    const transactionsWithIds = transactions.map(tx => ({
      ...tx,
      id: tx.id || this.generateTransactionId()
    }));

    session.transactions.push(...transactionsWithIds);
    session.lastActivity = new Date();
    
    this.sessions.set(sessionId, session);
    await this.persistSession(sessionId, session);

    return new Response(JSON.stringify({ 
      success: true, 
      addedCount: transactionsWithIds.length,
      totalTransactions: session.transactions.length 
    }), {
      headers: { "Content-Type": "application/json" }
    });
  }

  private async handleAddChatMessage(sessionId: string, message: ChatMessage): Promise<Response> {
    const session = await this.getSessionInternal(sessionId);
    if (!session) {
      return new Response(JSON.stringify({ 
        error: "Session not found" 
      }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      });
    }

    // Ensure message has an ID
    const messageWithId = {
      ...message,
      id: message.id || this.generateMessageId(),
      timestamp: message.timestamp || new Date(),
      status: "sent" as const
    };

    session.chatHistory.push(messageWithId);
    session.lastActivity = new Date();
    
    this.sessions.set(sessionId, session);
    await this.persistSession(sessionId, session);

    // Broadcast message to all connected WebSocket clients for this session
    await this.broadcastToSession(sessionId, {
      type: "chat",
      data: messageWithId,
      messageId: messageWithId.id,
      sessionId,
      timestamp: new Date()
    });

    return new Response(JSON.stringify({ 
      success: true, 
      messageId: messageWithId.id,
      totalMessages: session.chatHistory.length 
    }), {
      headers: { "Content-Type": "application/json" }
    });
  }

  private async handleAddAnalysisResult(sessionId: string, result: AnalysisResult): Promise<Response> {
    const session = await this.getSessionInternal(sessionId);
    if (!session) {
      return new Response(JSON.stringify({ 
        error: "Session not found" 
      }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      });
    }

    session.analysisResults.push(result);
    session.lastActivity = new Date();
    
    this.sessions.set(sessionId, session);
    await this.persistSession(sessionId, session);

    return new Response(JSON.stringify({ 
      success: true, 
      resultId: result.id,
      totalResults: session.analysisResults.length 
    }), {
      headers: { "Content-Type": "application/json" }
    });
  }

  private async handleUpdateUserPreferences(sessionId: string, preferences: Partial<UserPreferences>): Promise<Response> {
    const session = await this.getSessionInternal(sessionId);
    if (!session) {
      return new Response(JSON.stringify({ 
        error: "Session not found" 
      }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      });
    }

    session.userPreferences = { ...session.userPreferences, ...preferences };
    session.lastActivity = new Date();
    
    this.sessions.set(sessionId, session);
    await this.persistSession(sessionId, session);

    return new Response(JSON.stringify({ 
      success: true, 
      preferences: session.userPreferences 
    }), {
      headers: { "Content-Type": "application/json" }
    });
  }

  private async handleDeleteSession(sessionId: string): Promise<Response> {
    this.sessions.delete(sessionId);
    await this.ctx.storage.delete(`session:${sessionId}`);

    return new Response(JSON.stringify({ 
      success: true 
    }), {
      headers: { "Content-Type": "application/json" }
    });
  }

  private async handleListSessions(userId: string): Promise<Response> {
    const allSessions = await this.ctx.storage.list({ prefix: "session:" });
    const userSessions: SessionData[] = [];

    for (const [, sessionData] of allSessions) {
      const session = sessionData as SessionData;
      if (session.userId === userId) {
        userSessions.push(session);
      }
    }

    // Sort by last activity (most recent first)
    userSessions.sort((a, b) => 
      new Date(b.lastActivity).getTime() - new Date(a.lastActivity).getTime()
    );

    return new Response(JSON.stringify({ 
      success: true, 
      sessions: userSessions 
    }), {
      headers: { "Content-Type": "application/json" }
    });
  }

  private async handleGetChatHistory(sessionId: string, offset: number = 0, limit: number = 50): Promise<Response> {
    const session = await this.getSessionInternal(sessionId);
    if (!session) {
      return new Response(JSON.stringify({ 
        error: "Session not found" 
      }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      });
    }

    // Get paginated chat history (most recent first)
    const totalMessages = session.chatHistory.length;
    const startIndex = Math.max(0, totalMessages - offset - limit);
    const endIndex = Math.max(0, totalMessages - offset);
    
    const messages = session.chatHistory
      .slice(startIndex, endIndex)
      .reverse(); // Most recent first

    return new Response(JSON.stringify({ 
      success: true, 
      messages,
      totalMessages,
      hasMore: startIndex > 0
    }), {
      headers: { "Content-Type": "application/json" }
    });
  }

  // WebSocket handling methods
  private async handleWebSocketUpgrade(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const sessionId = url.searchParams.get("sessionId");
    const userId = url.searchParams.get("userId");

    if (!sessionId || !userId) {
      return new Response("Missing sessionId or userId", { status: 400 });
    }

    // Verify session exists
    const session = await this.getSessionInternal(sessionId);
    if (!session) {
      return new Response("Session not found", { status: 404 });
    }

    const webSocketPair = new WebSocketPair();
    const [client, server] = Object.values(webSocketPair);

    // Accept the WebSocket connection
    server.accept();

    // Store the connection
    const connectionId = this.generateConnectionId();
    const connection: WebSocketConnection = {
      webSocket: server,
      sessionId,
      userId,
      lastActivity: new Date()
    };

    this.webSocketConnections.set(connectionId, connection);

    // Set up WebSocket event handlers
    server.addEventListener("message", (event) => {
      this.handleWebSocketMessage(connectionId, event.data);
    });

    server.addEventListener("close", () => {
      this.handleWebSocketClose(connectionId);
    });

    server.addEventListener("error", (error) => {
      console.error("WebSocket error:", error);
      this.handleWebSocketClose(connectionId);
    });

    // Send initial connection confirmation
    const welcomeMessage: WebSocketMessage = {
      type: "status",
      data: { 
        connected: true, 
        sessionId,
        connectionId 
      },
      sessionId,
      timestamp: new Date()
    };

    server.send(JSON.stringify(welcomeMessage));

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  private async handleWebSocketMessage(connectionId: string, data: string): Promise<void> {
    try {
      const connection = this.webSocketConnections.get(connectionId);
      if (!connection) return;

      const message = JSON.parse(data) as WebSocketMessage;
      connection.lastActivity = new Date();

      switch (message.type) {
        case "chat":
          await this.handleWebSocketChatMessage(connection, message);
          break;
        
        case "typing":
          await this.handleTypingIndicator(connection, message);
          break;
        
        case "history":
          await this.handleHistoryRequest(connection, message);
          break;
        
        default:
          console.warn("Unknown WebSocket message type:", message.type);
      }
    } catch (error) {
      console.error("Error handling WebSocket message:", error);
      const connection = this.webSocketConnections.get(connectionId);
      if (connection) {
        const errorMessage: WebSocketMessage = {
          type: "error",
          data: { error: "Failed to process message" },
          sessionId: connection.sessionId,
          timestamp: new Date()
        };
        connection.webSocket.send(JSON.stringify(errorMessage));
      }
    }
  }

  private async handleWebSocketChatMessage(connection: WebSocketConnection, message: WebSocketMessage): Promise<void> {
    const chatMessage: ChatMessage = {
      id: this.generateMessageId(),
      role: "user",
      content: message.data.content,
      timestamp: new Date(),
      status: "sent"
    };

    // Add message to session
    await this.handleAddChatMessage(connection.sessionId, chatMessage);

    // Send confirmation back to sender
    const confirmMessage: WebSocketMessage = {
      type: "status",
      data: { 
        messageId: chatMessage.id, 
        status: "delivered" 
      },
      messageId: chatMessage.id,
      sessionId: connection.sessionId,
      timestamp: new Date()
    };

    connection.webSocket.send(JSON.stringify(confirmMessage));
  }

  private async handleTypingIndicator(connection: WebSocketConnection, message: WebSocketMessage): Promise<void> {
    const typingData = message.data as TypingIndicator;
    const typingKey = `${connection.sessionId}:${connection.userId}`;

    if (typingData.isTyping) {
      this.typingIndicators.set(typingKey, {
        userId: connection.userId,
        isTyping: true,
        timestamp: new Date()
      });
    } else {
      this.typingIndicators.delete(typingKey);
    }

    // Broadcast typing indicator to other users in the session
    await this.broadcastToSession(connection.sessionId, {
      type: "typing",
      data: {
        userId: connection.userId,
        isTyping: typingData.isTyping
      },
      sessionId: connection.sessionId,
      timestamp: new Date()
    }, connection.userId);
  }

  private async handleHistoryRequest(connection: WebSocketConnection, message: WebSocketMessage): Promise<void> {
    const { offset = 0, limit = 50 } = message.data;
    const session = await this.getSessionInternal(connection.sessionId);
    
    if (!session) {
      const errorMessage: WebSocketMessage = {
        type: "error",
        data: { error: "Session not found" },
        sessionId: connection.sessionId,
        timestamp: new Date()
      };
      connection.webSocket.send(JSON.stringify(errorMessage));
      return;
    }

    // Get paginated history
    const totalMessages = session.chatHistory.length;
    const startIndex = Math.max(0, totalMessages - offset - limit);
    const endIndex = Math.max(0, totalMessages - offset);
    
    const messages = session.chatHistory
      .slice(startIndex, endIndex)
      .reverse();

    const historyMessage: WebSocketMessage = {
      type: "history",
      data: {
        messages,
        totalMessages,
        hasMore: startIndex > 0,
        offset,
        limit
      },
      sessionId: connection.sessionId,
      timestamp: new Date()
    };

    connection.webSocket.send(JSON.stringify(historyMessage));
  }

  private handleWebSocketClose(connectionId: string): void {
    const connection = this.webSocketConnections.get(connectionId);
    if (connection) {
      // Remove typing indicator if user was typing
      const typingKey = `${connection.sessionId}:${connection.userId}`;
      this.typingIndicators.delete(typingKey);

      // Broadcast that user stopped typing
      this.broadcastToSession(connection.sessionId, {
        type: "typing",
        data: {
          userId: connection.userId,
          isTyping: false
        },
        sessionId: connection.sessionId,
        timestamp: new Date()
      }, connection.userId);

      this.webSocketConnections.delete(connectionId);
    }
  }

  private async broadcastToSession(sessionId: string, message: WebSocketMessage, excludeUserId?: string): Promise<void> {
    const messageStr = JSON.stringify(message);
    
    for (const [connectionId, connection] of this.webSocketConnections) {
      if (connection.sessionId === sessionId && 
          (!excludeUserId || connection.userId !== excludeUserId)) {
        try {
          connection.webSocket.send(messageStr);
        } catch (error) {
          console.error("Failed to send message to WebSocket:", error);
          // Remove broken connection
          this.webSocketConnections.delete(connectionId);
        }
      }
    }
  }

  private async getSessionInternal(sessionId: string): Promise<SessionData | undefined> {
    let session = this.sessions.get(sessionId);
    
    if (!session) {
      session = await this.loadSession(sessionId);
      if (session) {
        this.sessions.set(sessionId, session);
      }
    }

    return session;
  }

  private async persistSession(sessionId: string, session: SessionData): Promise<void> {
    await this.ctx.storage.put(`session:${sessionId}`, session);
  }

  private async loadSession(sessionId: string): Promise<SessionData | undefined> {
    const sessionData = await this.ctx.storage.get(`session:${sessionId}`);
    return sessionData as SessionData | undefined;
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }

  private generateTransactionId(): string {
    return `tx_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }

  private generateMessageId(): string {
    return `msg_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }

  private generateConnectionId(): string {
    return `conn_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }

  private initializeCleanup(): void {
    // Set up cleanup interval for inactive sessions (2+ hours)
    // Note: In Cloudflare Workers, we rely on the alarm() method for cleanup
    // The setInterval approach doesn't work in the Workers environment
    // Instead, we'll use the alarm API for periodic cleanup
  }

  private async cleanupInactiveSessions(): Promise<void> {
    const now = new Date();
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const thirtyMinutesAgo = new Date(now.getTime() - 30 * 60 * 1000);

    // Clean up inactive WebSocket connections (30 minutes)
    const connectionsToRemove: string[] = [];
    for (const [connectionId, connection] of this.webSocketConnections) {
      if (connection.lastActivity < thirtyMinutesAgo) {
        connectionsToRemove.push(connectionId);
      }
    }

    for (const connectionId of connectionsToRemove) {
      const connection = this.webSocketConnections.get(connectionId);
      if (connection) {
        try {
          connection.webSocket.close();
        } catch (error) {
          // Ignore errors when closing inactive connections
        }
        this.webSocketConnections.delete(connectionId);
      }
    }

    // Clean up typing indicators (5 minutes)
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
    const typingToRemove: string[] = [];
    for (const [key, indicator] of this.typingIndicators) {
      if (indicator.timestamp < fiveMinutesAgo) {
        typingToRemove.push(key);
      }
    }

    for (const key of typingToRemove) {
      this.typingIndicators.delete(key);
    }

    // Clean up in-memory sessions
    for (const [sessionId, session] of this.sessions) {
      if (new Date(session.lastActivity) < twoHoursAgo) {
        this.sessions.delete(sessionId);
      }
    }

    // Clean up persisted sessions
    const allSessions = await this.ctx.storage.list({ prefix: "session:" });
    const sessionsToDelete: string[] = [];

    for (const [storageKey, sessionData] of allSessions) {
      const session = sessionData as SessionData;
      if (new Date(session.lastActivity) < twoHoursAgo) {
        sessionsToDelete.push(storageKey);
      }
    }

    if (sessionsToDelete.length > 0) {
      await this.ctx.storage.delete(sessionsToDelete);
    }
  }

  // Cleanup on object destruction
  async alarm(): Promise<void> {
    await this.cleanupInactiveSessions();
  }
}
