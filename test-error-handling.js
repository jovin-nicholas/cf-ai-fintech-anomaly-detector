/**
 * Test script for enhanced error handling functionality
 */

// Test the error handling UI components
function testErrorHandling() {
    console.log('Testing error handling improvements...');
    
    // Test if FintechApp is available
    if (typeof window !== 'undefined' && window.fintechApp) {
        const app = window.fintechApp;
        
        // Test different error types
        console.log('Testing error notification types...');
        
        // Test success message
        app.showSuccessMessage('Test success message');
        
        setTimeout(() => {
            // Test warning message
            app.showWarningMessage('Test warning message');
        }, 1000);
        
        setTimeout(() => {
            // Test error message with retry
            app.showError('Test error with retry option', {
                showRetry: true,
                persistent: false
            });
        }, 2000);
        
        setTimeout(() => {
            // Test critical error
            app.showError('Critical error requiring page refresh', {
                persistent: true,
                showRefresh: true,
                severity: 'error'
            });
        }, 3000);
        
        // Test network status handling
        console.log('Testing network status...');
        app.updateConnectionUI();
        
        // Test error categorization
        console.log('Testing error categorization...');
        
        const testErrors = [
            new Error('Network request failed'),
            new Error('AI service timeout'),
            new Error('Rate limit exceeded'),
            new Error('Unauthorized access'),
            new Error('Invalid JSON format'),
            new Error('Session expired'),
            new Error('Unknown error type')
        ];
        
        testErrors.forEach((error, index) => {
            setTimeout(() => {
                app.handleError(error, `Test error ${index + 1}`);
            }, (index + 1) * 1000);
        });
        
    } else {
        console.warn('FintechApp not available for testing');
    }
}

// Test WebSocket error handling
function testWebSocketErrorHandling() {
    console.log('Testing WebSocket error handling...');
    
    if (typeof WebSocketChatClient !== 'undefined') {
        // Create a test client
        const testClient = new WebSocketChatClient('test-session', 'test-user');
        
        // Set up error handlers
        testClient.onError = (error) => {
            console.log('WebSocket error handled:', error);
        };
        
        testClient.onConnectionStateChange = (newState, oldState) => {
            console.log(`WebSocket state changed: ${oldState} -> ${newState}`);
        };
        
        // Test connection states
        console.log('Current connection state:', testClient.getConnectionState());
        console.log('Is connected and ready:', testClient.isConnectedAndReady());
        console.log('Queued messages:', testClient.getQueuedMessageCount());
        console.log('Reconnect attempts:', testClient.getReconnectAttempts());
        
        // Cleanup after test
        setTimeout(() => {
            testClient.destroy();
            console.log('WebSocket test client destroyed');
        }, 5000);
        
    } else {
        console.warn('WebSocketChatClient not available for testing');
    }
}

// Test retry mechanisms
function testRetryMechanisms() {
    console.log('Testing retry mechanisms...');
    
    // Simulate a failing operation
    const failingOperation = async () => {
        if (Math.random() < 0.7) { // 70% failure rate
            throw new Error('Simulated failure');
        }
        return 'Success!';
    };
    
    // Test with enhanced error handling
    if (typeof window !== 'undefined' && window.fintechApp) {
        const app = window.fintechApp;
        
        app.withErrorHandling(failingOperation, 'test operation')
            .then(result => {
                console.log('Operation succeeded:', result);
                app.showSuccessMessage('Test operation completed successfully');
            })
            .catch(error => {
                console.log('Operation failed after retries:', error);
            });
    }
}

// Test offline handling
function testOfflineHandling() {
    console.log('Testing offline handling...');
    
    if (typeof window !== 'undefined' && window.fintechApp) {
        const app = window.fintechApp;
        
        // Simulate going offline
        console.log('Simulating offline state...');
        app.isOnline = false;
        app.updateConnectionUI();
        
        // Try to perform operations while offline
        app.offlineQueue.push(() => {
            console.log('Queued operation executed');
            return Promise.resolve();
        });
        
        // Simulate coming back online
        setTimeout(() => {
            console.log('Simulating back online...');
            app.isOnline = true;
            app.processOfflineQueue();
            app.updateConnectionUI();
        }, 3000);
    }
}

// Run tests when page loads
if (typeof window !== 'undefined') {
    window.addEventListener('load', () => {
        console.log('Starting error handling tests...');
        
        // Wait for app to initialize
        setTimeout(() => {
            testErrorHandling();
        }, 1000);
        
        setTimeout(() => {
            testWebSocketErrorHandling();
        }, 2000);
        
        setTimeout(() => {
            testRetryMechanisms();
        }, 3000);
        
        setTimeout(() => {
            testOfflineHandling();
        }, 4000);
    });
} else {
    console.log('Running in server environment, tests available for browser');
}

// Export for manual testing
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        testErrorHandling,
        testWebSocketErrorHandling,
        testRetryMechanisms,
        testOfflineHandling
    };
}