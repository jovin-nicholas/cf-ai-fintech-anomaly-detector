/**
 * Enhanced WebSocket Chat Client with comprehensive error handling and recovery
 */
class WebSocketChatClient {
    constructor(sessionId, userId) {
        this.sessionId = sessionId;
        this.userId = userId;
        this.ws = null;
        this.isConnected = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectDelay = 1000; // Start with 1 second
        this.maxReconnectDelay = 30000; // Max 30 seconds
        this.messageQueue = [];
        this.typingTimeout = null;
        this.isTyping = false;
        this.connectionTimeout = null;
        this.healthCheckInterval = null;
        this.lastPongTime = null;
        
        // Connection state
        this.connectionState = 'disconnected'; // disconnected, connecting, connected, reconnecting, failed
        
        // Event handlers
        this.onMessage = null;
        this.onTyping = null;
        this.onStatus = null;
        this.onError = null;
        this.onConnect = null;
        this.onDisconnect = null;
        this.onConnectionStateChange = null;
        
        // Check if browser supports WebSocket
        if (!window.WebSocket) {
            console.error('WebSocket is not supported in this browser');
            this.setConnectionState('failed');
            return;
        }

        // Check if online
        if (!navigator.onLine) {
            console.warn('Browser is offline, WebSocket connection will be delayed');
            this.setConnectionState('offline');
            this.setupOnlineOfflineHandlers();
            return;
        }

        this.setupOnlineOfflineHandlers();
        this.connect();
    }

    setConnectionState(newState) {
        if (this.connectionState !== newState) {
            const oldState = this.connectionState;
            this.connectionState = newState;
            console.log(`WebSocket connection state changed: ${oldState} -> ${newState}`);
            
            if (this.onConnectionStateChange) {
                this.onConnectionStateChange(newState, oldState);
            }
        }
    }

    setupOnlineOfflineHandlers() {
        window.addEventListener('online', () => {
            console.log('Browser came back online');
            if (this.connectionState === 'offline' || this.connectionState === 'failed') {
                this.setConnectionState('disconnected');
                this.reconnectAttempts = 0; // Reset attempts when coming back online
                this.connect();
            }
        });

        window.addEventListener('offline', () => {
            console.log('Browser went offline');
            this.setConnectionState('offline');
            this.closeConnection();
        });
    }

    connect() {
        if (!navigator.onLine) {
            this.setConnectionState('offline');
            return;
        }

        if (this.ws && (this.ws.readyState === WebSocket.CONNECTING || this.ws.readyState === WebSocket.OPEN)) {
            return;
        }

        this.setConnectionState('connecting');
        
        // Clear any existing connection timeout
        if (this.connectionTimeout) {
            clearTimeout(this.connectionTimeout);
        }

        // Set connection timeout
        this.connectionTimeout = setTimeout(() => {
            console.error('WebSocket connection timeout');
            this.handleConnectionError(new Error('Connection timeout'));
        }, 10000); // 10 second timeout

        try {
            const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            const host = window.location.host;
            const wsUrl = `${protocol}//${host}/api/ws?sessionId=${this.sessionId}&userId=${this.userId}`;
            
            console.log('Connecting to WebSocket:', wsUrl);
            this.ws = new WebSocket(wsUrl);
            
            this.ws.onopen = () => {
                console.log('WebSocket connected');
                this.clearConnectionTimeout();
                this.setConnectionState('connected');
                this.isConnected = true;
                this.reconnectAttempts = 0;
                this.reconnectDelay = 1000; // Reset delay
                
                // Start health check
                this.startHealthCheck();
                
                // Send queued messages
                this.flushMessageQueue();
                
                if (this.onConnect) {
                    this.onConnect();
                }
            };
            
            this.ws.onmessage = (event) => {
                try {
                    const message = JSON.parse(event.data);
                    this.handleMessage(message);
                } catch (error) {
                    console.error('Failed to parse WebSocket message:', error, event.data);
                    this.handleError(new Error('Invalid message format received'));
                }
            };
            
            this.ws.onclose = (event) => {
                console.log('WebSocket disconnected:', event.code, event.reason);
                this.clearConnectionTimeout();
                this.stopHealthCheck();
                this.isConnected = false;
                
                if (this.onDisconnect) {
                    this.onDisconnect(event);
                }
                
                // Handle different close codes
                if (event.code === 1000) {
                    // Normal closure
                    this.setConnectionState('disconnected');
                } else if (event.code === 1006) {
                    // Abnormal closure - likely network issue
                    this.setConnectionState('reconnecting');
                    this.scheduleReconnect();
                } else if (event.code >= 4000) {
                    // Custom error codes - don't retry
                    this.setConnectionState('failed');
                    this.handleError(new Error(`Connection failed: ${event.reason || 'Server rejected connection'}`));
                } else {
                    // Other errors - attempt to reconnect
                    this.setConnectionState('reconnecting');
                    this.scheduleReconnect();
                }
            };
            
            this.ws.onerror = (error) => {
                console.error('WebSocket error:', error);
                this.clearConnectionTimeout();
                this.handleConnectionError(error);
            };
            
        } catch (error) {
            console.error('Failed to create WebSocket connection:', error);
            this.clearConnectionTimeout();
            this.handleConnectionError(error);
        }
    }

    clearConnectionTimeout() {
        if (this.connectionTimeout) {
            clearTimeout(this.connectionTimeout);
            this.connectionTimeout = null;
        }
    }

    handleConnectionError(error) {
        this.setConnectionState('reconnecting');
        this.handleError(error);
        this.scheduleReconnect();
    }

    handleError(error) {
        if (this.onError) {
            this.onError(error);
        }
    }

    startHealthCheck() {
        // Send ping every 30 seconds to keep connection alive
        this.healthCheckInterval = setInterval(() => {
            if (this.isConnected && this.ws.readyState === WebSocket.OPEN) {
                try {
                    this.ws.send(JSON.stringify({ type: 'ping', timestamp: Date.now() }));
                    
                    // Check if we haven't received a pong in too long
                    if (this.lastPongTime && Date.now() - this.lastPongTime > 60000) {
                        console.warn('No pong received in 60 seconds, reconnecting...');
                        this.closeConnection();
                        this.scheduleReconnect();
                    }
                } catch (error) {
                    console.error('Failed to send ping:', error);
                    this.scheduleReconnect();
                }
            }
        }, 30000);
    }

    stopHealthCheck() {
        if (this.healthCheckInterval) {
            clearInterval(this.healthCheckInterval);
            this.healthCheckInterval = null;
        }
    }

    scheduleReconnect() {
        if (!navigator.onLine) {
            this.setConnectionState('offline');
            return;
        }

        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            console.error('Max reconnection attempts reached');
            this.setConnectionState('failed');
            this.handleError(new Error('Failed to reconnect after multiple attempts'));
            return;
        }

        this.reconnectAttempts++;
        const delay = Math.min(
            this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1), 
            this.maxReconnectDelay
        );
        
        console.log(`Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
        
        setTimeout(() => {
            if (navigator.onLine) {
                this.connect();
            } else {
                this.setConnectionState('offline');
            }
        }, delay);
    }

    flushMessageQueue() {
        while (this.messageQueue.length > 0 && this.isConnected) {
            const message = this.messageQueue.shift();
            try {
                this.ws.send(JSON.stringify(message));
            } catch (error) {
                console.error('Failed to send queued message:', error);
                // Put the message back at the front of the queue
                this.messageQueue.unshift(message);
                break;
            }
        }
    }

    handleMessage(message) {
        switch (message.type) {
            case 'chat':
                if (this.onMessage) {
                    this.onMessage(message.data);
                }
                break;
                
            case 'typing':
                if (this.onTyping) {
                    this.onTyping(message.data);
                }
                break;
                
            case 'status':
                if (this.onStatus) {
                    this.onStatus(message.data);
                }
                break;
                
            case 'history':
                if (this.onMessage) {
                    // Handle batch history messages
                    message.data.messages.forEach(msg => {
                        this.onMessage(msg, true); // true indicates it's historical
                    });
                }
                break;
                
            case 'pong':
                this.lastPongTime = Date.now();
                console.debug('Received pong from server');
                break;
                
            case 'error':
                console.error('WebSocket error message:', message.data);
                const error = new Error(message.data.error || 'Unknown server error');
                this.handleError(error);
                break;
                
            default:
                console.warn('Unknown message type:', message.type, message);
        }
    }

    sendMessage(content, type = 'chat') {
        const message = {
            type,
            sessionId: this.sessionId,
            userId: this.userId,
            content,
            timestamp: new Date().toISOString()
        };

        if (this.isConnected && this.ws.readyState === WebSocket.OPEN) {
            try {
                this.ws.send(JSON.stringify(message));
                return true;
            } catch (error) {
                console.error('Failed to send message:', error);
                this.messageQueue.push(message);
                this.handleError(error);
                return false;
            }
        } else {
            console.log('WebSocket not connected, queuing message');
            this.messageQueue.push(message);
            
            // Try to reconnect if not already trying
            if (this.connectionState === 'disconnected') {
                this.connect();
            }
            return false;
        }
    }

    sendTyping(isTyping = true) {
        if (!this.isConnected) return;

        clearTimeout(this.typingTimeout);
        
        if (isTyping && !this.isTyping) {
            this.isTyping = true;
            this.sendMessage('typing', 'typing');
            
            // Auto-stop typing after 5 seconds
            this.typingTimeout = setTimeout(() => {
                this.sendTyping(false);
            }, 5000);
        } else if (!isTyping && this.isTyping) {
            this.isTyping = false;
            this.sendMessage('stopped', 'typing');
        }
    }

    loadHistory(offset = 0, limit = 50) {
        if (!this.isConnected) {
            console.warn('Cannot load history: WebSocket not connected');
            return false;
        }

        try {
            this.ws.send(JSON.stringify({
                type: 'load_history',
                sessionId: this.sessionId,
                offset,
                limit
            }));
            return true;
        } catch (error) {
            console.error('Failed to load history:', error);
            this.handleError(error);
            return false;
        }
    }

    closeConnection() {
        this.stopHealthCheck();
        
        if (this.ws) {
            // Close with normal closure code
            this.ws.close(1000, 'Client initiated close');
            this.ws = null;
        }
        
        this.isConnected = false;
        this.setConnectionState('disconnected');
    }

    destroy() {
        this.closeConnection();
        this.clearConnectionTimeout();
        
        // Clear all timeouts
        if (this.typingTimeout) {
            clearTimeout(this.typingTimeout);
        }
        
        // Remove event listeners
        window.removeEventListener('online', this.handleOnline);
        window.removeEventListener('offline', this.handleOffline);
        
        // Clear message queue
        this.messageQueue = [];
        
        // Clear all callbacks
        this.onMessage = null;
        this.onTyping = null;
        this.onStatus = null;
        this.onError = null;
        this.onConnect = null;
        this.onDisconnect = null;
        this.onConnectionStateChange = null;
    }

    // Utility methods
    getConnectionState() {
        return this.connectionState;
    }

    isConnectedAndReady() {
        return this.isConnected && this.ws && this.ws.readyState === WebSocket.OPEN;
    }

    getQueuedMessageCount() {
        return this.messageQueue.length;
    }

    getReconnectAttempts() {
        return this.reconnectAttempts;
    }

    // Force reconnection (useful for manual retry)
    forceReconnect() {
        console.log('Forcing WebSocket reconnection');
        this.reconnectAttempts = 0; // Reset attempts
        this.closeConnection();
        
        setTimeout(() => {
            this.connect();
        }, 1000);
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = WebSocketChatClient;
}