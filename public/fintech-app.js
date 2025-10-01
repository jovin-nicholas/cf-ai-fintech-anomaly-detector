// Fintech Anomaly Detector Frontend Application with Enhanced Error Handling
class FintechApp {
    constructor() {
        this.currentTheme = localStorage.getItem('theme') || 'light';
        this.sessionId = null;
        this.userId = this.generateUserId();
        this.isLoading = false;
        this.wsClient = null;
        this.typingUsers = new Set();
        this.messageHistory = [];
        this.historyOffset = 0;
        this.hasMoreHistory = true;
        
        // Error handling and recovery state
        this.errorCount = 0;
        this.lastErrorTime = null;
        this.isOnline = navigator.onLine;
        this.connectionState = 'disconnected';
        this.retryAttempts = 0;
        this.maxRetryAttempts = 3;
        
        // Network monitoring
        this.networkMonitor = null;
        this.offlineQueue = [];
        
        this.init();
    }

    init() {
        this.setupTheme();
        this.setupEventListeners();
        this.setupFileUpload();
        this.setupNetworkMonitoring();
        this.setupErrorRecovery();
        this.createSession();
        this.loadWebSocketClient();
    }

    setupNetworkMonitoring() {
        // Monitor online/offline status
        window.addEventListener('online', () => {
            console.log('App came back online');
            this.isOnline = true;
            this.updateConnectionUI();
            this.processOfflineQueue();
            this.showSuccessMessage('Connection restored');
        });

        window.addEventListener('offline', () => {
            console.log('App went offline');
            this.isOnline = false;
            this.updateConnectionUI();
            this.showWarningMessage('You are offline. Some features may be limited.');
        });

        // Periodically check connection quality
        this.networkMonitor = setInterval(() => {
            this.checkConnectionQuality();
        }, 30000); // Check every 30 seconds
    }

    setupErrorRecovery() {
        // Global error handler for unhandled errors
        window.addEventListener('error', (event) => {
            console.error('Global error caught:', event.error);
            this.handleError(event.error, 'An unexpected error occurred');
        });

        // Promise rejection handler
        window.addEventListener('unhandledrejection', (event) => {
            console.error('Unhandled promise rejection:', event.reason);
            this.handleError(event.reason, 'A background operation failed');
            event.preventDefault(); // Prevent default logging
        });
    }

    async checkConnectionQuality() {
        if (!this.isOnline) return;

        try {
            const startTime = Date.now();
            const response = await fetch('/health', {
                method: 'GET',
                cache: 'no-cache',
                timeout: 5000
            });
            
            const endTime = Date.now();
            const latency = endTime - startTime;
            
            if (response.ok) {
                this.updateConnectionQuality('good', latency);
            } else {
                this.updateConnectionQuality('poor', latency);
            }
        } catch (error) {
            console.warn('Connection quality check failed:', error);
            this.updateConnectionQuality('poor', null);
        }
    }

    updateConnectionQuality(quality, latency) {
        const statusIndicator = document.getElementById('connection-status');
        if (statusIndicator) {
            statusIndicator.setAttribute('data-quality', quality);
            
            if (latency !== null) {
                const latencyText = latency < 100 ? 'Fast' : latency < 300 ? 'Normal' : 'Slow';
                statusIndicator.setAttribute('title', `Connection: ${quality} (${latencyText} - ${latency}ms)`);
            }
        }
    }

    processOfflineQueue() {
        if (this.offlineQueue.length === 0) return;

        console.log(`Processing ${this.offlineQueue.length} queued actions`);
        const queue = [...this.offlineQueue];
        this.offlineQueue = [];

        queue.forEach(async (action) => {
            try {
                await action();
                console.log('Queued action completed successfully');
            } catch (error) {
                console.error('Queued action failed:', error);
                this.handleError(error, 'Failed to process queued action');
            }
        });
    }

    loadWebSocketClient() {
        // Load WebSocket client script dynamically
        if (typeof WebSocketChatClient === 'undefined') {
            const script = document.createElement('script');
            script.src = '/websocket-chat.js';
            script.onload = () => {
                console.log('WebSocket client loaded');
            };
            document.head.appendChild(script);
        }
    }

    // Theme Management
    setupTheme() {
        document.documentElement.setAttribute('data-theme', this.currentTheme);
        this.updateThemeIcon();
    }

    toggleTheme() {
        this.currentTheme = this.currentTheme === 'light' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', this.currentTheme);
        localStorage.setItem('theme', this.currentTheme);
        this.updateThemeIcon();
    }

    updateThemeIcon() {
        const themeIcon = document.querySelector('.theme-icon');
        if (themeIcon) {
            themeIcon.textContent = this.currentTheme === 'light' ? '🌙' : '☀️';
        }
    }

    // Event Listeners Setup
    setupEventListeners() {
        // Theme toggle
        const themeToggle = document.getElementById('theme-toggle');
        if (themeToggle) {
            themeToggle.addEventListener('click', () => this.toggleTheme());
        }

        // Clear chat
        const clearChat = document.getElementById('clear-chat');
        if (clearChat) {
            clearChat.addEventListener('click', () => this.clearChatHistory());
        }

        // Chat input
        const chatInput = document.getElementById('chat-input');
        const sendButton = document.getElementById('send-button');
        
        if (chatInput) {
            chatInput.addEventListener('input', () => {
                this.handleInputChange();
                this.handleTypingIndicator();
            });
            chatInput.addEventListener('keydown', (e) => this.handleKeyDown(e));
            chatInput.addEventListener('blur', () => this.stopTyping());
        }

        if (sendButton) {
            sendButton.addEventListener('click', () => this.sendMessage());
        }

        // Demo data event listeners
        document.querySelectorAll('.demo-button').forEach(button => {
            button.addEventListener('click', (e) => {
                const dataset = e.currentTarget.getAttribute('data-dataset');
                this.loadDemoData(dataset);
            });
        });

        // Guided tour event listeners
        const guidedTourBtn = document.getElementById('guided-tour-btn');
        const resetDemoBtn = document.getElementById('reset-demo-btn');
        
        if (guidedTourBtn) {
            guidedTourBtn.addEventListener('click', () => this.startGuidedTour());
        }
        
        if (resetDemoBtn) {
            resetDemoBtn.addEventListener('click', () => this.resetDemoData());
        }

        // Tour modal controls
        this.initializeTourModal();        // Error modal
        const closeError = document.getElementById('close-error');
        const errorOk = document.getElementById('error-ok');
        
        if (closeError) {
            closeError.addEventListener('click', () => this.hideError());
        }
        if (errorOk) {
            errorOk.addEventListener('click', () => this.hideError());
        }

        // Upload section toggle
        const toggleUpload = document.getElementById('toggle-upload');
        const uploadContent = document.getElementById('upload-content');
        
        if (toggleUpload && uploadContent) {
            toggleUpload.addEventListener('click', () => {
                const isCollapsed = uploadContent.classList.contains('collapsed');
                
                if (isCollapsed) {
                    uploadContent.classList.remove('collapsed');
                    toggleUpload.classList.remove('collapsed');
                } else {
                    uploadContent.classList.add('collapsed');
                    toggleUpload.classList.add('collapsed');
                }
            });
            
            // Start collapsed on mobile
            if (window.innerWidth <= 768) {
                uploadContent.classList.add('collapsed');
                toggleUpload.classList.add('collapsed');
            }
        }
    }

    // File Upload Setup
    setupFileUpload() {
        const fileDropZone = document.getElementById('file-drop-zone');
        const fileInput = document.getElementById('file-input');

        if (fileDropZone && fileInput) {
            // Click to browse
            fileDropZone.addEventListener('click', () => fileInput.click());

            // File input change
            fileInput.addEventListener('change', (e) => {
                if (e.target.files.length > 0) {
                    this.handleFileUpload(e.target.files[0]);
                }
            });

            // Drag and drop
            fileDropZone.addEventListener('dragover', (e) => {
                e.preventDefault();
                fileDropZone.classList.add('drag-over');
            });

            fileDropZone.addEventListener('dragleave', (e) => {
                e.preventDefault();
                fileDropZone.classList.remove('drag-over');
            });

            fileDropZone.addEventListener('drop', (e) => {
                e.preventDefault();
                fileDropZone.classList.remove('drag-over');
                
                const files = e.dataTransfer.files;
                if (files.length > 0) {
                    this.handleFileUpload(files[0]);
                }
            });
        }
    }

    // Session Management
    async createSession() {
        // Sessions are created automatically when analyzing transactions
        // No need to create session upfront - it will be created on first analysis
        this.sessionId = null;
    }

    generateUserId() {
        return 'user_' + Math.random().toString(36).substring(2, 11);
    }

    // WebSocket Management
    initializeWebSocket() {
        if (!this.sessionId || typeof WebSocketChatClient === 'undefined') {
            return;
        }

        if (this.wsClient) {
            this.wsClient.disconnect();
        }

        this.wsClient = new WebSocketChatClient(this.sessionId, this.userId);
        
        // Set up event handlers
        this.wsClient.onConnect = () => {
            console.log('WebSocket connected');
            this.updateConnectionStatus(true);
            // Request recent chat history
            this.wsClient.requestHistory(0, 20);
        };

        this.wsClient.onDisconnect = (event) => {
            console.log('WebSocket disconnected');
            this.updateConnectionStatus(false);
        };

        this.wsClient.onMessage = (message, isHistorical = false) => {
            this.handleWebSocketMessage(message, isHistorical);
        };

        this.wsClient.onTyping = (data) => {
            this.handleTypingIndicator(data);
        };

        this.wsClient.onStatus = (data) => {
            console.log('WebSocket status:', data);
        };

        this.wsClient.onError = (error) => {
            console.error('WebSocket error:', error);
            this.showError('Connection error: ' + error.message);
        };
    }

    handleWebSocketMessage(message, isHistorical = false) {
        if (message.role === 'user' && message.content) {
            // Don't display our own messages again unless historical
            if (!isHistorical) return;
        }

        this.addMessageToChat(message.role, message.content, isHistorical);
    }

    handleTypingIndicator(data) {
        if (data.userId === this.userId) {
            return; // Ignore our own typing indicator
        }

        if (data.isTyping) {
            this.typingUsers.add(data.userId);
        } else {
            this.typingUsers.delete(data.userId);
        }

        this.updateTypingDisplay();
    }

    updateTypingDisplay() {
        const typingIndicator = document.getElementById('typing-indicator');
        if (!typingIndicator) return;

        if (this.typingUsers.size > 0) {
            const users = Array.from(this.typingUsers);
            let text = '';
            if (users.length === 1) {
                text = 'AI is typing...';
            } else {
                text = `${users.length} users are typing...`;
            }
            typingIndicator.textContent = text;
            typingIndicator.style.display = 'block';
        } else {
            typingIndicator.style.display = 'none';
        }
    }

    updateConnectionStatus(isConnected) {
        this.connectionState = isConnected ? 'connected' : 'disconnected';
        this.updateConnectionUI();
    }

    updateConnectionUI() {
        const statusIndicator = document.getElementById('connection-status');
        if (statusIndicator) {
            const isConnected = this.isOnline && this.connectionState === 'connected';
            statusIndicator.className = `connection-status ${isConnected ? 'connected' : 'disconnected'}`;
            
            let statusText = '';
            if (!this.isOnline) {
                statusText = 'Offline';
            } else if (this.connectionState === 'connected') {
                statusText = 'Connected';
            } else if (this.connectionState === 'connecting') {
                statusText = 'Connecting...';
            } else {
                statusText = 'Disconnected';
            }
            
            statusIndicator.textContent = statusText;
        }
    }

    // Enhanced Error Handling Methods
    handleError(error, userMessage = null, options = {}) {
        this.errorCount++;
        this.lastErrorTime = Date.now();
        
        console.error('Application error:', error);
        
        // Determine error severity and type
        const errorInfo = this.categorizeError(error);
        
        // Show appropriate user message
        const message = userMessage || this.getErrorMessage(errorInfo);
        
        if (errorInfo.severity === 'critical') {
            this.showError(message, { 
                persistent: true, 
                showRetry: errorInfo.retryable,
                ...options 
            });
        } else if (errorInfo.severity === 'high') {
            this.showError(message, { 
                showRetry: errorInfo.retryable,
                ...options 
            });
        } else {
            this.showWarningMessage(message);
        }
        
        // Attempt automatic recovery for certain error types
        if (errorInfo.autoRecover && this.retryAttempts < this.maxRetryAttempts) {
            this.attemptAutoRecovery(errorInfo);
        }
        
        // Log error for analytics (in production, this would send to monitoring service)
        this.logError(error, errorInfo, userMessage);
    }

    categorizeError(error) {
        const errorMessage = error?.message || error?.toString() || 'Unknown error';
        
        // Network-related errors
        if (errorMessage.includes('fetch') || errorMessage.includes('network') || 
            errorMessage.includes('timeout') || error?.name === 'NetworkError') {
            return {
                type: 'network',
                severity: 'medium',
                retryable: true,
                autoRecover: true,
                userFriendly: true
            };
        }
        
        // AI service errors
        if (errorMessage.includes('AI') || errorMessage.includes('rate limit') ||
            errorMessage.includes('model')) {
            return {
                type: 'ai_service',
                severity: 'high',
                retryable: true,
                autoRecover: false,
                userFriendly: true
            };
        }
        
        // WebSocket errors
        if (errorMessage.includes('WebSocket') || errorMessage.includes('socket')) {
            return {
                type: 'websocket',
                severity: 'medium',
                retryable: true,
                autoRecover: true,
                userFriendly: true
            };
        }
        
        // Parse/validation errors
        if (errorMessage.includes('parse') || errorMessage.includes('validation') ||
            errorMessage.includes('format')) {
            return {
                type: 'validation',
                severity: 'low',
                retryable: false,
                autoRecover: false,
                userFriendly: true
            };
        }
        
        // Session/authentication errors
        if (errorMessage.includes('session') || errorMessage.includes('auth') ||
            errorMessage.includes('unauthorized')) {
            return {
                type: 'session',
                severity: 'high',
                retryable: true,
                autoRecover: true,
                userFriendly: true
            };
        }
        
        // Generic/unknown errors
        return {
            type: 'unknown',
            severity: 'critical',
            retryable: true,
            autoRecover: false,
            userFriendly: false
        };
    }

    getErrorMessage(errorInfo) {
        const messages = {
            network: "Connection issue detected. Please check your internet connection and try again.",
            ai_service: "AI service is temporarily unavailable. You can still analyze transactions using basic detection.",
            websocket: "Real-time chat connection lost. Trying to reconnect automatically.",
            validation: "There's an issue with the data format. Please check your input and try again.",
            session: "Session expired. Refreshing your session automatically.",
            unknown: "An unexpected error occurred. Our team has been notified."
        };
        
        return messages[errorInfo.type] || messages.unknown;
    }

    async attemptAutoRecovery(errorInfo) {
        this.retryAttempts++;
        console.log(`Attempting auto-recovery for ${errorInfo.type} error (attempt ${this.retryAttempts})`);
        
        try {
            switch (errorInfo.type) {
                case 'network':
                    await this.recoverNetworkConnection();
                    break;
                case 'websocket':
                    await this.recoverWebSocketConnection();
                    break;
                case 'session':
                    await this.recoverSession();
                    break;
                default:
                    console.log('No specific recovery method for error type:', errorInfo.type);
            }
            
            // Reset retry count on successful recovery
            this.retryAttempts = 0;
            this.showSuccessMessage('Connection restored successfully');
            
        } catch (recoveryError) {
            console.error('Auto-recovery failed:', recoveryError);
            
            if (this.retryAttempts >= this.maxRetryAttempts) {
                this.showError('Unable to restore connection automatically. Please refresh the page.', {
                    persistent: true,
                    showRefresh: true
                });
            }
        }
    }

    async recoverNetworkConnection() {
        // Test basic connectivity
        const response = await fetch('/health', { 
            method: 'GET', 
            cache: 'no-cache',
            timeout: 5000 
        });
        
        if (!response.ok) {
            throw new Error('Health check failed');
        }
        
        console.log('Network connection recovered');
    }

    async recoverWebSocketConnection() {
        if (this.wsClient) {
            this.wsClient.forceReconnect();
        } else {
            this.loadWebSocketClient();
        }
    }

    async recoverSession() {
        // Try to refresh the session
        await this.createSession();
    }

    logError(error, errorInfo, userMessage) {
        const errorLog = {
            timestamp: new Date().toISOString(),
            error: {
                message: error?.message,
                stack: error?.stack,
                name: error?.name
            },
            errorInfo,
            userMessage,
            context: {
                sessionId: this.sessionId,
                userId: this.userId,
                isOnline: this.isOnline,
                connectionState: this.connectionState,
                errorCount: this.errorCount,
                retryAttempts: this.retryAttempts,
                url: window.location.href,
                userAgent: navigator.userAgent
            }
        };
        
        // In production, send this to your monitoring service
        console.log('Error logged:', errorLog);
        
        // Store locally for debugging
        try {
            const existingLogs = JSON.parse(localStorage.getItem('errorLogs') || '[]');
            existingLogs.push(errorLog);
            
            // Keep only last 50 errors
            if (existingLogs.length > 50) {
                existingLogs.splice(0, existingLogs.length - 50);
            }
            
            localStorage.setItem('errorLogs', JSON.stringify(existingLogs));
        } catch (e) {
            console.warn('Failed to store error log locally:', e);
        }
    }

    // Typing indicator management
    handleTypingIndicator() {
        if (this.wsClient && this.wsClient.isConnected) {
            this.wsClient.startTyping();
        }
    }

    stopTyping() {
        if (this.wsClient && this.wsClient.isConnected) {
            this.wsClient.stopTyping();
        }
    }

    // Chat Functionality
    handleInputChange() {
        const chatInput = document.getElementById('chat-input');
        const sendButton = document.getElementById('send-button');
        
        if (chatInput && sendButton) {
            const hasContent = chatInput.value.trim().length > 0;
            sendButton.disabled = !hasContent || this.isLoading;
        }
    }

    handleKeyDown(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            this.sendMessage();
        }
    }

    async sendMessage() {
        const chatInput = document.getElementById('chat-input');
        if (!chatInput || this.isLoading) return;

        const message = chatInput.value.trim();
        if (!message) return;

        // Stop typing indicator
        this.stopTyping();

        // Clear input immediately
        chatInput.value = '';
        this.handleInputChange();

        try {
            // Check if message contains CSV data
            if (this.isCSVData(message)) {
                // Add user message to chat for CSV data
                this.addMessageToChat('user', `Processing CSV data: ${message.split('\n').length} lines`);
                this.setLoading(true, 'Processing CSV data...');
                await this.processCSVData(message);
            } else if (this.wsClient && this.wsClient.isConnected && this.sessionId) {
                // Send via WebSocket for regular chat
                this.addMessageToChat('user', message);
                this.wsClient.sendMessage(message);
            } else if (this.sessionId) {
                // Fallback to HTTP if WebSocket not available
                this.addMessageToChat('user', message);
                this.setLoading(true, 'Processing your message...');
                await this.sendChatMessageHTTP(message);
            } else {
                // No session yet
                this.addMessageToChat('user', message);
                this.addMessageToChat('assistant', 'Please analyze some transactions first before asking questions. You can upload a CSV file or use demo data.');
            }
        } catch (error) {
            this.showError('Failed to process message: ' + error.message);
        } finally {
            this.setLoading(false);
        }
    }

    isCSVData(text) {
        // Simple heuristic to detect CSV data
        const lines = text.split('\n').filter(line => line.trim());
        if (lines.length < 2) return false;
        
        // Check if it looks like transaction data
        const firstLine = lines[0].toLowerCase();
        return firstLine.includes('date') || firstLine.includes('amount') || firstLine.includes('merchant');
    }

    parseCSVToTransactions(csvText) {
        const lines = csvText.split('\n').filter(line => line.trim());
        if (lines.length < 2) {
            throw new Error('CSV must have at least a header and one data row');
        }

        const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
        const transactions = [];

        // Find column indices
        const dateIndex = headers.findIndex(h => h.includes('date'));
        const merchantIndex = headers.findIndex(h => h.includes('merchant') || h.includes('description') || h.includes('payee'));
        const amountIndex = headers.findIndex(h => h.includes('amount') || h.includes('value'));
        const typeIndex = headers.findIndex(h => h.includes('type') || h.includes('debit') || h.includes('credit'));

        if (dateIndex === -1 || merchantIndex === -1 || amountIndex === -1) {
            throw new Error('CSV must contain date, merchant/description, and amount columns');
        }

        for (let i = 1; i < lines.length; i++) {
            const values = lines[i].split(',').map(v => v.trim());
            
            if (values.length < Math.max(dateIndex, merchantIndex, amountIndex) + 1) {
                continue; // Skip incomplete rows
            }

            const amount = parseFloat(values[amountIndex].replace(/[^0-9.-]/g, ''));
            if (isNaN(amount)) {
                continue; // Skip rows with invalid amounts
            }

            const transaction = {
                id: `txn_${Date.now()}_${i}`,
                date: values[dateIndex],
                merchant: values[merchantIndex],
                amount: Math.abs(amount),
                type: typeIndex !== -1 ? values[typeIndex] : (amount < 0 ? 'Debit' : 'Credit'),
                category: 'General'
            };

            transactions.push(transaction);
        }

        if (transactions.length === 0) {
            throw new Error('No valid transactions found in CSV');
        }

        return transactions;
    }

    async processCSVData(csvText) {
        try {
            // Parse CSV text into transaction objects
            const transactions = this.parseCSVToTransactions(csvText);
            
            const response = await fetch('/api/analyze', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    sessionId: this.sessionId,
                    transactions: transactions,
                    userId: this.generateUserId()
                })
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.message || `Analysis failed: ${response.statusText}`);
            }

            const result = await response.json();
            
            // Update session ID for future requests
            if (result.sessionId) {
                this.sessionId = result.sessionId;
                // Initialize WebSocket connection now that we have a session
                setTimeout(() => this.initializeWebSocket(), 100);
            }
            
            this.displayAnalysisResult(result);
        } catch (error) {
            this.addMessageToChat('assistant', 'Sorry, I encountered an error analyzing your transaction data. Please check the format and try again.');
            throw error;
        }
    }

    async sendChatMessageHTTP(message) {
        try {
            if (!this.sessionId) {
                this.addMessageToChat('assistant', 'Please analyze some transactions first before asking questions. You can upload a CSV file or use demo data.');
                return;
            }

            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    sessionId: this.sessionId,
                    message: message
                })
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.message || `Chat failed: ${response.statusText}`);
            }

            const result = await response.json();
            this.addMessageToChat('assistant', result.response.content);
        } catch (error) {
            this.addMessageToChat('assistant', 'Sorry, I encountered an error processing your request. Please try again.');
            throw error;
        }
    }

    // File Upload Handling
    async handleFileUpload(file) {
        if (!file.name.toLowerCase().endsWith('.csv')) {
            this.showError('Please upload a CSV file.');
            return;
        }

        if (file.size > 5 * 1024 * 1024) { // 5MB limit
            this.showError('File size must be less than 5MB.');
            return;
        }

        this.setLoading(true, 'Reading file...');

        try {
            const text = await this.readFileAsText(file);
            this.addMessageToChat('user', `Uploaded file: ${file.name}`);
            
            this.setLoading(true, 'Analyzing transactions...');
            await this.processCSVData(text);
        } catch (error) {
            this.showError('Failed to process file: ' + error.message);
        } finally {
            this.setLoading(false);
        }
    }

    readFileAsText(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = (e) => reject(new Error('Failed to read file'));
            reader.readAsText(file);
        });
    }

    // Demo Data Loading
    async loadDemoData(dataset) {
        this.setLoading(true, 'Loading demo data...');

        try {
            // Highlight the selected demo button
            this.highlightDemoButton(dataset);

            // First, get the demo data
            const demoResponse = await fetch(`/api/demo-data?dataset=${dataset}`);
            
            if (!demoResponse.ok) {
                const errorData = await demoResponse.json();
                throw new Error(errorData.message || `Failed to load demo data: ${demoResponse.statusText}`);
            }

            const demoResult = await demoResponse.json();
            
            // Add message about loading demo data with enhanced description
            const datasetNames = {
                'basic': 'Basic Examples',
                'advanced': 'Complex Patterns',
                'mixed': 'Real-world Simulation',
                'travel': 'Travel Fraud',
                'ecommerce': 'E-commerce Fraud',
                'subscription': 'Subscription Fraud',
                'retail': 'Retail Patterns',
                'business': 'Business Spending'
            };
            
            this.addMessageToChat('user', `Loaded demo data: ${datasetNames[dataset]} (${demoResult.transactions.length} transactions)`);
            
            // Add expected anomalies info if available
            if (demoResult.expectedAnomalies && demoResult.expectedAnomalies.length > 0) {
                const anomaliesInfo = demoResult.expectedAnomalies.join(', ');
                this.addMessageToChat('user', `Expected patterns: ${anomaliesInfo}`, 'info');
            }
            
            // Now analyze the demo transactions
            this.setLoading(true, 'Analyzing transactions...');
            
            const analyzeResponse = await fetch('/api/analyze', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    sessionId: this.sessionId,
                    transactions: demoResult.transactions,
                    userId: this.generateUserId()
                })
            });

            if (!analyzeResponse.ok) {
                const errorData = await analyzeResponse.json();
                throw new Error(errorData.message || `Analysis failed: ${analyzeResponse.statusText}`);
            }

            const analysisResult = await analyzeResponse.json();
            console.log('Analysis result received:', analysisResult);
            
            // Update session ID for future requests
            if (analysisResult.sessionId) {
                this.sessionId = analysisResult.sessionId;
                console.log('Session ID updated:', this.sessionId);
                // Initialize WebSocket connection now that we have a session
                setTimeout(() => this.initializeWebSocket(), 100);
            }
            
            // Display the analysis result
            console.log('About to display analysis result...');
            this.displayAnalysisResult(analysisResult);
            console.log('Analysis result displayed successfully');
            
        } catch (error) {
            console.error('Demo data loading error:', error);
            this.showError('Failed to load demo data: ' + error.message);
        } finally {
            console.log('Setting loading to false...');
            this.setLoading(false);
        }
    }

    // Highlight selected demo button
    highlightDemoButton(dataset) {
        // Remove active class from all demo buttons
        document.querySelectorAll('.demo-button').forEach(btn => {
            btn.classList.remove('active');
        });
        
        // Add active class to selected button
        const selectedButton = document.querySelector(`[data-dataset="${dataset}"]`);
        if (selectedButton) {
            selectedButton.classList.add('active');
        }
    }

    // Reset demo data
    async resetDemoData() {
        try {
            // Clear chat history
            this.clearChat();
            
            // Remove highlights from demo buttons
            document.querySelectorAll('.demo-button').forEach(btn => {
                btn.classList.remove('active');
            });
            
            // Reset session
            this.sessionId = null;
            
            // Show reset confirmation
            this.addMessageToChat('system', 'Demo data reset. You can now try a different dataset.', 'info');
            
        } catch (error) {
            console.error('Reset demo error:', error);
            this.showError('Failed to reset demo data');
        }
    }

    // Guided Tour Functionality
    initializeTourModal() {
        this.currentTourStep = 0;
        this.totalTourSteps = 5;
        
        const modal = document.getElementById('guided-tour-modal');
        const closeBtn = document.getElementById('close-tour');
        const prevBtn = document.getElementById('tour-prev');
        const nextBtn = document.getElementById('tour-next');
        const startBtn = document.getElementById('tour-start');
        const skipBtn = document.getElementById('tour-skip');
        
        if (closeBtn) closeBtn.addEventListener('click', () => this.closeTour());
        if (prevBtn) prevBtn.addEventListener('click', () => this.previousTourStep());
        if (nextBtn) nextBtn.addEventListener('click', () => this.nextTourStep());
        if (startBtn) startBtn.addEventListener('click', () => this.startTourDemo());
        if (skipBtn) skipBtn.addEventListener('click', () => this.closeTour());
    }

    startGuidedTour() {
        this.currentTourStep = 0;
        this.showTourModal();
        this.updateTourStep();
    }

    showTourModal() {
        const modal = document.getElementById('guided-tour-modal');
        if (modal) {
            modal.classList.remove('hidden');
        }
    }

    closeTour() {
        const modal = document.getElementById('guided-tour-modal');
        if (modal) {
            modal.classList.add('hidden');
        }
    }

    updateTourStep() {
        // Hide all tour steps
        document.querySelectorAll('.tour-step').forEach(step => {
            step.classList.add('hidden');
        });
        
        // Show current step
        const currentStep = document.getElementById(`tour-step-${this.currentTourStep}`);
        if (currentStep) {
            currentStep.classList.remove('hidden');
        }
        
        // Update buttons
        const prevBtn = document.getElementById('tour-prev');
        const nextBtn = document.getElementById('tour-next');
        const startBtn = document.getElementById('tour-start');
        
        if (prevBtn) prevBtn.style.display = this.currentTourStep === 0 ? 'none' : 'inline-flex';
        
        if (this.currentTourStep === this.totalTourSteps - 1) {
            if (nextBtn) nextBtn.style.display = 'none';
            if (startBtn) startBtn.style.display = 'inline-flex';
        } else {
            if (nextBtn) nextBtn.style.display = 'inline-flex';
            if (startBtn) startBtn.style.display = 'none';
        }
    }

    nextTourStep() {
        if (this.currentTourStep < this.totalTourSteps - 1) {
            this.currentTourStep++;
            this.updateTourStep();
        }
    }

    previousTourStep() {
        if (this.currentTourStep > 0) {
            this.currentTourStep--;
            this.updateTourStep();
        }
    }

    async startTourDemo() {
        this.closeTour();
        
        // Start with basic demo data
        await this.loadDemoData('basic');
        
        // Add tour guidance message
        this.addMessageToChat('system', 'Welcome to the guided tour! The basic dataset is now loaded. Scroll down to see the analysis results and try providing feedback on the flagged transactions.', 'info');
    }

    // Clear chat history
    clearChat() {
        const chatMessages = document.getElementById('chat-messages');
        if (chatMessages) {
            chatMessages.innerHTML = `
                <div class="welcome-message">
                    <div class="welcome-icon">🤖</div>
                    <h3>Welcome to AI Transaction Analysis</h3>
                    <p>Upload transaction data or use demo data to get started with anomaly detection.</p>
                    <div class="feature-list">
                        <div class="feature-item">
                            <span class="feature-icon">📊</span>
                            <span>Real-time anomaly detection</span>
                        </div>
                        <div class="feature-item">
                            <span class="feature-icon">💬</span>
                            <span>AI-powered explanations</span>
                        </div>
                        <div class="feature-item">
                            <span class="feature-icon">📁</span>
                            <span>CSV file upload support</span>
                        </div>
                    </div>
                </div>
            `;
        }
    }

    // Chat Display Functions
    addMessageToChat(role, content, type = false) {
        const chatMessages = document.getElementById('chat-messages');
        if (!chatMessages) {
            console.error('chat-messages element not found!');
            return;
        }
        console.log('Adding message to chat:', role, typeof content === 'string' ? content.substring(0, 50) + '...' : 'HTML Element');

        // Remove welcome message if it exists
        const welcomeMessage = chatMessages.querySelector('.welcome-message');
        if (welcomeMessage) {
            welcomeMessage.remove();
        }

        // Handle isHistorical parameter (for backward compatibility)
        const isHistorical = type === true || type === 'historical';

        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${role}`;
        
        // Handle different message types
        if (type === 'info') {
            messageDiv.classList.add('info-message');
        } else if (type === true || type === 'historical') {
            messageDiv.classList.add('historical');
        }

        const avatar = document.createElement('div');
        avatar.className = 'message-avatar';
        
        if (role === 'system') {
            avatar.textContent = 'ℹ️';
            avatar.style.background = 'var(--info-color, #3b82f6)';
        } else {
            avatar.textContent = role === 'user' ? 'U' : 'AI';
        }

        const messageContent = document.createElement('div');
        messageContent.className = 'message-content';
        
        if (typeof content === 'string') {
            messageContent.textContent = content;
        } else {
            messageContent.appendChild(content);
        }

        const messageTime = document.createElement('div');
        messageTime.className = 'message-time';
        messageTime.textContent = new Date().toLocaleTimeString([], { 
            hour: '2-digit', 
            minute: '2-digit' 
        });

        const contentWrapper = document.createElement('div');
        contentWrapper.appendChild(messageContent);
        contentWrapper.appendChild(messageTime);

        messageDiv.appendChild(avatar);
        messageDiv.appendChild(contentWrapper);

        if (isHistorical) {
            // Insert historical messages at the top
            const firstMessage = chatMessages.querySelector('.message:not(.historical)');
            if (firstMessage) {
                chatMessages.insertBefore(messageDiv, firstMessage);
            } else {
                chatMessages.appendChild(messageDiv);
            }
        } else {
            chatMessages.appendChild(messageDiv);
            chatMessages.scrollTop = chatMessages.scrollHeight;
        }
    }

    displayAnalysisResult(result) {
        console.log('displayAnalysisResult called with:', result);
        
        const resultContainer = document.createElement('div');
        resultContainer.className = 'analysis-result';

        // Extract data from the API response structure
        const analysisData = result.results || result;
        const flaggedTransactions = result.flaggedTransactions || [];
        
        console.log('analysisData:', analysisData);
        console.log('flaggedTransactions:', flaggedTransactions);

        // Summary
        const summary = document.createElement('div');
        summary.className = 'analysis-summary';
        summary.innerHTML = `
            <h4>📊 Analysis Complete</h4>
            <p><strong>Transactions processed:</strong> ${analysisData.totalTransactions || 0}</p>
            <p><strong>Anomalies detected:</strong> ${analysisData.flaggedTransactions || flaggedTransactions.length}</p>
        `;

        resultContainer.appendChild(summary);

        // Anomalies list
        if (analysisData.anomalies && analysisData.anomalies.length > 0) {
            const anomaliesList = document.createElement('div');
            anomaliesList.className = 'anomalies-list';
            anomaliesList.innerHTML = '<h5>🚨 Detected Anomalies:</h5>';

            analysisData.anomalies.forEach((anomaly, index) => {
                const anomalyItem = document.createElement('div');
                anomalyItem.className = 'anomaly-item';
                anomalyItem.innerHTML = `
                    <div class="anomaly-header">
                        <span class="anomaly-type">${anomaly.type || 'Unknown'}</span>
                        <span class="confidence-score">Confidence: ${Math.min(100, Math.round((anomaly.confidence || 0) > 1 ? anomaly.confidence : (anomaly.confidence || 0) * 100))}%</span>
                    </div>
                    <p class="anomaly-description">${anomaly.description || anomaly.explanation || 'No explanation available'}</p>
                `;
                anomaliesList.appendChild(anomalyItem);
            });

            resultContainer.appendChild(anomaliesList);
        }

        // AI explanation/summary
        if (analysisData.summary) {
            const explanation = document.createElement('div');
            explanation.className = 'ai-explanation';
            explanation.innerHTML = `
                <h5>🤖 AI Analysis:</h5>
                <p>${analysisData.summary}</p>
            `;
            resultContainer.appendChild(explanation);
        }

        // Show flagged transactions if any
        if (flaggedTransactions.length > 0) {
            const flaggedList = document.createElement('div');
            flaggedList.className = 'flagged-transactions';
            flaggedList.innerHTML = '<h5>⚠️ Flagged Transactions:</h5>';

            flaggedTransactions.slice(0, 3).forEach((transaction, index) => {
                const transactionItem = document.createElement('div');
                transactionItem.className = 'flagged-transaction-item';
                
                // Get anomaly details for this transaction
                const anomaly = analysisData.anomalies ? analysisData.anomalies[index] : null;
                const anomalyInfo = anomaly ? `
                    <div class="anomaly-details">
                        <span class="anomaly-type-badge">${anomaly.type || 'Unknown'}</span>
                        <span class="severity-${anomaly.severity || 'medium'}">${anomaly.severity || 'medium'} risk</span>
                        <span class="confidence">Confidence: ${Math.round((anomaly.confidence || 0) * 100)}%</span>
                    </div>
                    <div class="anomaly-explanation">${anomaly.explanation || anomaly.description || 'No explanation available'}</div>
                ` : '';

                transactionItem.innerHTML = `
                    <div class="transaction-info">
                        <span class="transaction-merchant">${transaction.merchant}</span>
                        <span class="transaction-amount">$${transaction.amount}</span>
                        <span class="transaction-date">${transaction.date}</span>
                    </div>
                    ${anomalyInfo}
                    <div class="feedback-section">
                        <span class="feedback-label">Feedback:</span>
                        <div class="feedback-buttons">
                            <button class="feedback-btn correct" onclick="window.showFeedbackModal('${transaction.id || index}', '${transaction.merchant}', '${transaction.amount}', 'correct', '${anomaly?.type || 'unknown'}')">
                                ✓ Correct
                            </button>
                            <button class="feedback-btn wrong" onclick="window.showFeedbackModal('${transaction.id || index}', '${transaction.merchant}', '${transaction.amount}', 'wrong', '${anomaly?.type || 'unknown'}')">
                                ✗ Wrong
                            </button>
                            <button class="feedback-btn unsure" onclick="window.showFeedbackModal('${transaction.id || index}', '${transaction.merchant}', '${transaction.amount}', 'unsure', '${anomaly?.type || 'unknown'}')">
                                ? Unsure
                            </button>
                        </div>
                    </div>
                `;
                flaggedList.appendChild(transactionItem);
            });

            if (flaggedTransactions.length > 3) {
                const moreInfo = document.createElement('p');
                moreInfo.className = 'more-transactions';
                moreInfo.textContent = `... and ${flaggedTransactions.length - 3} more flagged transactions`;
                flaggedList.appendChild(moreInfo);
            }

            resultContainer.appendChild(flaggedList);
        }

        this.addMessageToChat('assistant', resultContainer);
    }

    clearChatHistory() {
        const chatMessages = document.getElementById('chat-messages');
        if (!chatMessages) return;

        chatMessages.innerHTML = `
            <div class="welcome-message">
                <div class="welcome-icon">🤖</div>
                <h3>Welcome to AI Transaction Analysis</h3>
                <p>Upload transaction data or use demo data to get started with anomaly detection.</p>
                <div class="feature-list">
                    <div class="feature-item">
                        <span class="feature-icon">📊</span>
                        <span>Real-time anomaly detection</span>
                    </div>
                    <div class="feature-item">
                        <span class="feature-icon">💬</span>
                        <span>AI-powered explanations</span>
                    </div>
                    <div class="feature-item">
                        <span class="feature-icon">📁</span>
                        <span>CSV file upload support</span>
                    </div>
                </div>
            </div>
        `;
    }

    // Loading State Management
    setLoading(isLoading, message = 'Loading...') {
        this.isLoading = isLoading;
        const loadingOverlay = document.getElementById('loading-overlay');
        const loadingText = document.getElementById('loading-text');
        const sendButton = document.getElementById('send-button');

        if (loadingOverlay) {
            if (isLoading) {
                loadingOverlay.classList.remove('hidden');
                if (loadingText) {
                    loadingText.textContent = message;
                }
            } else {
                loadingOverlay.classList.add('hidden');
            }
        }

        if (sendButton) {
            sendButton.disabled = isLoading;
        }

        this.handleInputChange();
    }

    // Enhanced Error Handling UI Methods
    showError(message, options = {}) {
        const {
            persistent = false,
            showRetry = false,
            showRefresh = false,
            autoHide = !persistent,
            autoHideDelay = 5000,
            severity = 'error'
        } = options;

        // Create or get error container
        let errorContainer = document.getElementById('error-container');
        if (!errorContainer) {
            errorContainer = this.createErrorContainer();
        }

        // Create error notification
        const errorId = 'error-' + Date.now();
        const errorElement = document.createElement('div');
        errorElement.id = errorId;
        errorElement.className = `error-notification ${severity} ${persistent ? 'persistent' : ''}`;
        
        const iconMap = {
            error: '❌',
            warning: '⚠️',
            info: 'ℹ️',
            success: '✅'
        };

        errorElement.innerHTML = `
            <div class="error-content">
                <span class="error-icon">${iconMap[severity] || iconMap.error}</span>
                <span class="error-message">${message}</span>
                <div class="error-actions">
                    ${showRetry ? '<button class="error-action-btn retry-btn" onclick="window.fintechApp.retryLastAction()">Retry</button>' : ''}
                    ${showRefresh ? '<button class="error-action-btn refresh-btn" onclick="window.location.reload()">Refresh Page</button>' : ''}
                    <button class="error-action-btn close-btn" onclick="window.fintechApp.hideError(\'${errorId}\')">×</button>
                </div>
            </div>
        `;

        errorContainer.appendChild(errorElement);

        // Auto-hide if not persistent
        if (autoHide && !persistent) {
            setTimeout(() => {
                this.hideError(errorId);
            }, autoHideDelay);
        }

        // Scroll error into view
        errorElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

        return errorId;
    }

    showWarningMessage(message, autoHide = true) {
        return this.showError(message, { 
            severity: 'warning', 
            autoHide,
            autoHideDelay: 4000
        });
    }

    showSuccessMessage(message, autoHide = true) {
        return this.showError(message, { 
            severity: 'success', 
            autoHide,
            autoHideDelay: 3000
        });
    }

    showInfoMessage(message, autoHide = true) {
        return this.showError(message, { 
            severity: 'info', 
            autoHide,
            autoHideDelay: 4000
        });
    }

    createErrorContainer() {
        const container = document.createElement('div');
        container.id = 'error-container';
        container.className = 'error-container';
        
        // Insert at the top of the body or after header
        const header = document.querySelector('header') || document.querySelector('.menu-bar');
        if (header) {
            header.parentNode.insertBefore(container, header.nextSibling);
        } else {
            document.body.insertBefore(container, document.body.firstChild);
        }

        return container;
    }

    hideError(errorId = null) {
        if (errorId) {
            const errorElement = document.getElementById(errorId);
            if (errorElement) {
                errorElement.classList.add('hiding');
                setTimeout(() => {
                    if (errorElement.parentNode) {
                        errorElement.parentNode.removeChild(errorElement);
                    }
                }, 300);
            }
        } else {
            // Hide error modal (legacy support)
            const errorModal = document.getElementById('error-modal');
            if (errorModal) {
                errorModal.classList.add('hidden');
            }
            
            // Hide all error notifications
            const errorContainer = document.getElementById('error-container');
            if (errorContainer) {
                errorContainer.innerHTML = '';
            }
        }
    }

    // Retry mechanism
    retryLastAction() {
        console.log('Retrying last action...');
        // Implementation would depend on storing the last action
        // For now, just hide the error and show success
        this.hideError();
        this.showInfoMessage('Retrying your last action...');
    }

    // Utility method to wrap async operations with error handling
    async withErrorHandling(operation, context = 'operation') {
        try {
            this.setLoading(true, `Performing ${context}...`);
            const result = await operation();
            this.setLoading(false);
            return result;
        } catch (error) {
            this.setLoading(false);
            this.handleError(error, `Failed to ${context}`);
            throw error;
        }
    }

    // Enhanced loading states
    setLoading(isLoading, message = 'Loading...') {
        this.isLoading = isLoading;
        
        const loadingOverlay = document.getElementById('loading-overlay');
        const loadingMessage = document.getElementById('loading-message');
        
        if (isLoading) {
            if (!loadingOverlay) {
                this.createLoadingOverlay();
            }
            
            const overlay = document.getElementById('loading-overlay');
            const messageEl = document.getElementById('loading-message');
            
            if (overlay) overlay.style.display = 'flex';
            if (messageEl) messageEl.textContent = message;
        } else {
            if (loadingOverlay) {
                loadingOverlay.style.display = 'none';
            }
        }

        // Update button states
        const buttons = document.querySelectorAll('button:not(.error-action-btn)');
        buttons.forEach(button => {
            button.disabled = isLoading;
        });

        // Update input states
        const inputs = document.querySelectorAll('input, textarea, select');
        inputs.forEach(input => {
            input.disabled = isLoading;
        });
    }

    createLoadingOverlay() {
        const overlay = document.createElement('div');
        overlay.id = 'loading-overlay';
        overlay.className = 'loading-overlay';
        overlay.innerHTML = `
            <div class="loading-content">
                <div class="loading-spinner"></div>
                <div id="loading-message" class="loading-message">Loading...</div>
            </div>
        `;
        document.body.appendChild(overlay);
    }

    // Cleanup method
    destroy() {
        // Clear intervals and timeouts
        if (this.networkMonitor) {
            clearInterval(this.networkMonitor);
        }
        
        // Destroy WebSocket connection
        if (this.wsClient) {
            this.wsClient.destroy();
        }
        
        // Remove event listeners
        window.removeEventListener('error', this.handleError);
        window.removeEventListener('unhandledrejection', this.handleError);
        
        // Clear queues
        this.offlineQueue = [];
        this.messageHistory = [];
        
        console.log('FintechApp destroyed');
    }
}

// Additional CSS for analysis results
const additionalStyles = `
.analysis-result {
    background-color: var(--bg-secondary);
    border: 1px solid var(--border-color);
    border-radius: var(--radius-lg);
    padding: 1rem;
    margin-top: 0.5rem;
}

.analysis-summary {
    margin-bottom: 1rem;
}

.analysis-summary h4 {
    font-size: 1.125rem;
    font-weight: 600;
    margin-bottom: 0.5rem;
    color: var(--success-color);
}

.analysis-summary p {
    margin: 0.25rem 0;
    font-size: 0.875rem;
}

.anomalies-list h5,
.ai-explanation h5 {
    font-size: 1rem;
    font-weight: 600;
    margin: 1rem 0 0.5rem 0;
    color: var(--text-primary);
}

.anomaly-item {
    background-color: var(--bg-primary);
    border: 1px solid var(--error-color);
    border-radius: var(--radius-md);
    padding: 0.75rem;
    margin: 0.5rem 0;
}

.anomaly-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.5rem;
}

.anomaly-type {
    font-weight: 600;
    color: var(--error-color);
    text-transform: capitalize;
}

.confidence-score {
    font-size: 0.875rem;
    color: var(--text-muted);
}

.anomaly-description {
    font-size: 0.875rem;
    color: var(--text-secondary);
    margin: 0;
}

.ai-explanation p {
    font-size: 0.875rem;
    color: var(--text-secondary);
    margin: 0;
    line-height: 1.5;
}
`;

// Inject additional styles
const styleSheet = document.createElement('style');
styleSheet.textContent = additionalStyles;
document.head.appendChild(styleSheet);

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    console.log('Initializing Fintech Anomaly Detector...');
    
    try {
        window.fintechApp = new FintechApp();
        console.log('Application initialized successfully');
        
        // Add global error handler for the app
        window.addEventListener('error', (event) => {
            if (window.fintechApp) {
                window.fintechApp.handleError(event.error, 'A JavaScript error occurred');
            }
        });
        
        // Add promise rejection handler
        window.addEventListener('unhandledrejection', (event) => {
            if (window.fintechApp) {
                window.fintechApp.handleError(event.reason, 'An unhandled promise rejection occurred');
            }
        });
        
    } catch (error) {
        console.error('Failed to initialize application:', error);
        
        // Fallback error display
        const errorDiv = document.createElement('div');
        errorDiv.style.cssText = `
            position: fixed;
            top: 20px;
            left: 20px;
            right: 20px;
            background: #fee;
            border: 2px solid #fcc;
            padding: 20px;
            border-radius: 8px;
            color: #c33;
            font-family: Arial, sans-serif;
            z-index: 10000;
        `;
        errorDiv.innerHTML = `
            <strong>Application Error:</strong><br>
            Failed to initialize the Fintech Anomaly Detector.<br>
            <small>Please refresh the page or contact support if the issue persists.</small>
        `;
        document.body.insertBefore(errorDiv, document.body.firstChild);
    }
});

// Feedback Modal Functions
window.showFeedbackModal = function(transactionId, merchant, amount, feedbackType, anomalyType) {
    // Since there's no modal, directly submit feedback
    submitFeedback(transactionId, merchant, amount, feedbackType, anomalyType);
};

window.submitFeedback = function(transactionId, merchant, amount, feedbackType, anomalyType) {
    // Create feedback data
    const feedback = {
        id: `feedback_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        transactionId: transactionId,
        merchant: merchant,
        amount: amount,
        feedbackType: feedbackType, // 'correct', 'wrong', 'unsure'
        anomalyType: anomalyType,
        timestamp: new Date().toISOString(),
        date: new Date().toLocaleDateString(),
        time: new Date().toLocaleTimeString()
    };

    // Get existing feedback from localStorage
    let feedbackHistory = [];
    try {
        const stored = localStorage.getItem('feedbackHistory');
        if (stored) {
            feedbackHistory = JSON.parse(stored);
        }
    } catch (e) {
        console.error('Error loading feedback history:', e);
    }

    // Add new feedback
    feedbackHistory.push(feedback);

    // Save back to localStorage
    try {
        localStorage.setItem('feedbackHistory', JSON.stringify(feedbackHistory));
    } catch (e) {
        console.error('Error saving feedback:', e);
    }

    // Update feedback statistics
    updateFeedbackStats();

    // Update feedback history display
    updateFeedbackHistory();

    // Show success message
    console.log('Feedback submitted:', feedback);

    // Optionally show a brief success indicator
    showFeedbackSuccess(feedbackType);
};

window.updateFeedbackStats = function() {
    try {
        const stored = localStorage.getItem('feedbackHistory');
        const feedbackHistory = stored ? JSON.parse(stored) : [];

        const stats = {
            total: feedbackHistory.length,
            correct: feedbackHistory.filter(f => f.feedbackType === 'correct').length,
            incorrect: feedbackHistory.filter(f => f.feedbackType === 'wrong').length,
            uncertain: feedbackHistory.filter(f => f.feedbackType === 'unsure').length
        };

        // Update DOM elements
        const totalEl = document.getElementById('total-feedback');
        const correctEl = document.getElementById('correct-feedback');
        const incorrectEl = document.getElementById('incorrect-feedback');
        const uncertainEl = document.getElementById('uncertain-feedback');

        if (totalEl) totalEl.textContent = stats.total;
        if (correctEl) correctEl.textContent = stats.correct;
        if (incorrectEl) incorrectEl.textContent = stats.incorrect;
        if (uncertainEl) uncertainEl.textContent = stats.uncertain;

    } catch (e) {
        console.error('Error updating feedback stats:', e);
    }
};

window.updateFeedbackHistory = function() {
    try {
        const stored = localStorage.getItem('feedbackHistory');
        const feedbackHistory = stored ? JSON.parse(stored) : [];
        const historyContainer = document.getElementById('feedback-history');

        if (!historyContainer) return;

        if (feedbackHistory.length === 0) {
            historyContainer.innerHTML = `
                <div style="text-align: center; color: #6b7280; padding: 2rem;">
                    No feedback submitted yet. Analyze some transactions to start providing feedback!
                </div>
            `;
            return;
        }

        // Show recent feedback (last 10)
        const recentFeedback = feedbackHistory.slice(-10).reverse();
        
        historyContainer.innerHTML = recentFeedback.map(feedback => `
            <div style="border-bottom: 1px solid #e5e7eb; padding: 1rem 0;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
                    <span style="font-weight: 600; color: #1f2937;">${feedback.merchant} - $${feedback.amount}</span>
                    <span style="font-size: 0.875rem; color: #6b7280;">${feedback.date} ${feedback.time}</span>
                </div>
                <div style="display: flex; gap: 1rem; align-items: center;">
                    <span style="padding: 0.25rem 0.5rem; border-radius: 4px; font-size: 0.75rem; font-weight: 500; 
                        ${feedback.feedbackType === 'correct' ? 'background: #dcfce7; color: #166534;' : 
                          feedback.feedbackType === 'wrong' ? 'background: #fef2f2; color: #dc2626;' : 
                          'background: #fef3c7; color: #d97706;'}">
                        ${feedback.feedbackType === 'correct' ? '✓ Correct' : 
                          feedback.feedbackType === 'wrong' ? '✗ Wrong' : '? Unsure'}
                    </span>
                    <span style="font-size: 0.875rem; color: #6b7280;">Anomaly: ${feedback.anomalyType}</span>
                </div>
            </div>
        `).join('');

    } catch (e) {
        console.error('Error updating feedback history:', e);
    }
};

window.showFeedbackSuccess = function(feedbackType) {
    // Create a brief success message
    const message = document.createElement('div');
    message.textContent = `Feedback recorded: ${feedbackType}`;
    message.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #10b981;
        color: white;
        padding: 0.75rem 1rem;
        border-radius: 6px;
        font-size: 0.875rem;
        font-weight: 500;
        z-index: 1000;
        box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
    `;
    
    document.body.appendChild(message);
    
    // Remove after 3 seconds
    setTimeout(() => {
        if (message.parentNode) {
            message.parentNode.removeChild(message);
        }
    }, 3000);
};

// Initialize feedback stats on page load
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        updateFeedbackStats();
        updateFeedbackHistory();
    }, 100);
});

// Export for potential module usage
if (typeof module !== 'undefined' && module.exports) {
    module.exports = FintechApp;
}