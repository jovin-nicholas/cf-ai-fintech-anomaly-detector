// Simple frontend validation tests
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

describe('Frontend Files Validation', () => {
  it('should have fintech-app.html with required elements', () => {
    const htmlPath = join(process.cwd(), 'public', 'fintech-app.html');
    const htmlContent = readFileSync(htmlPath, 'utf-8');

    // Check for essential HTML structure
    expect(htmlContent).toContain('class="app-container"');
    expect(htmlContent).toContain('class="app-header"');
    expect(htmlContent).toContain('class="main-content"');
    expect(htmlContent).toContain('class="chat-container"');
    expect(htmlContent).toContain('id="chat-messages"');
    expect(htmlContent).toContain('id="file-drop-zone"');
    expect(htmlContent).toContain('id="chat-input"');
    expect(htmlContent).toContain('id="send-button"');
    
    // Check for demo data buttons
    expect(htmlContent).toContain('data-dataset="basic"');
    expect(htmlContent).toContain('data-dataset="advanced"');
    expect(htmlContent).toContain('data-dataset="mixed"');
    
    // Check for file upload
    expect(htmlContent).toContain('type="file"');
    expect(htmlContent).toContain('accept=".csv"');
    
    // Check for loading and error handling
    expect(htmlContent).toContain('id="loading-overlay"');
    expect(htmlContent).toContain('id="error-modal"');
  });

  it('should have fintech-styles.css with required CSS classes', () => {
    const cssPath = join(process.cwd(), 'public', 'fintech-styles.css');
    const cssContent = readFileSync(cssPath, 'utf-8');

    // Check for essential CSS classes
    const requiredClasses = [
      '.app-container',
      '.app-header',
      '.main-content',
      '.chat-container',
      '.chat-messages',
      '.file-drop-zone',
      '.demo-button',
      '.chat-input-section',
      '.loading-overlay',
      '.modal',
      '.hidden'
    ];

    requiredClasses.forEach(className => {
      expect(cssContent).toContain(className);
    });

    // Check for CSS variables
    expect(cssContent).toContain('--primary-color');
    expect(cssContent).toContain('--bg-primary');
    expect(cssContent).toContain('--text-primary');
    
    // Check for responsive design
    expect(cssContent).toContain('@media (max-width: 768px)');
    expect(cssContent).toContain('@media (max-width: 480px)');
  });

  it('should have fintech-app.js with required functionality', () => {
    const jsPath = join(process.cwd(), 'public', 'fintech-app.js');
    const jsContent = readFileSync(jsPath, 'utf-8');

    // Check for main class
    expect(jsContent).toContain('class FintechApp');
    
    // Check for essential methods
    expect(jsContent).toContain('setupTheme()');
    expect(jsContent).toContain('setupEventListeners()');
    expect(jsContent).toContain('setupFileUpload()');
    expect(jsContent).toContain('handleFileUpload');
    expect(jsContent).toContain('loadDemoData');
    expect(jsContent).toContain('sendMessage');
    expect(jsContent).toContain('setLoading');
    expect(jsContent).toContain('showError');
    
    // Check for API endpoints
    expect(jsContent).toContain('/api/analyze');
    expect(jsContent).toContain('/api/chat');
    expect(jsContent).toContain('/api/demo-data');
    
    // Check for drag and drop functionality
    expect(jsContent).toContain('dragover');
    expect(jsContent).toContain('dragleave');
    expect(jsContent).toContain('drop');
    
    // Check for theme management
    expect(jsContent).toContain('toggleTheme');
    expect(jsContent).toContain('localStorage');
  });

  it('should have updated index.html with navigation links', () => {
    const indexPath = join(process.cwd(), 'public', 'index.html');
    const indexContent = readFileSync(indexPath, 'utf-8');

    // Check for navigation links
    expect(indexContent).toContain('Launch Fintech App');
    expect(indexContent).toContain('/fintech-app.html');
    expect(indexContent).toContain('React Chat Interface');
  });
});

describe('Frontend Structure Requirements', () => {
  it('should meet responsive chat interface requirements', () => {
    const htmlPath = join(process.cwd(), 'public', 'fintech-app.html');
    const htmlContent = readFileSync(htmlPath, 'utf-8');

    // Requirements 4.1, 4.2 - Chat interface with message display
    expect(htmlContent).toContain('Transaction Analysis Chat');
    expect(htmlContent).toContain('chat-messages');
    expect(htmlContent).toContain('welcome-message');
    
    // Check for responsive elements
    expect(htmlContent).toContain('viewport');
    expect(htmlContent).toContain('width=device-width');
  });

  it('should meet file upload requirements', () => {
    const htmlPath = join(process.cwd(), 'public', 'fintech-app.html');
    const htmlContent = readFileSync(htmlPath, 'utf-8');
    
    const jsPath = join(process.cwd(), 'public', 'fintech-app.js');
    const jsContent = readFileSync(jsPath, 'utf-8');

    // Requirements 4.3 - File upload with drag-and-drop
    expect(htmlContent).toContain('file-drop-zone');
    expect(htmlContent).toContain('Drag and drop CSV files here');
    expect(jsContent).toContain('handleFileUpload');
    expect(jsContent).toContain('readFileAsText');
  });

  it('should meet demo data requirements', () => {
    const htmlPath = join(process.cwd(), 'public', 'fintech-app.html');
    const htmlContent = readFileSync(htmlPath, 'utf-8');
    
    const jsPath = join(process.cwd(), 'public', 'fintech-app.js');
    const jsContent = readFileSync(jsPath, 'utf-8');

    // Requirements 7.1, 7.2 - Demo data loading buttons
    expect(htmlContent).toContain('Try Demo Data');
    expect(htmlContent).toContain('Basic Examples');
    expect(htmlContent).toContain('Complex Patterns');
    expect(htmlContent).toContain('Real-world Simulation');
    expect(jsContent).toContain('loadDemoData');
  });

  it('should meet error handling and loading state requirements', () => {
    const htmlPath = join(process.cwd(), 'public', 'fintech-app.html');
    const htmlContent = readFileSync(htmlPath, 'utf-8');
    
    const jsPath = join(process.cwd(), 'public', 'fintech-app.js');
    const jsContent = readFileSync(jsPath, 'utf-8');

    // Basic error handling and loading states
    expect(htmlContent).toContain('loading-overlay');
    expect(htmlContent).toContain('error-modal');
    expect(jsContent).toContain('setLoading');
    expect(jsContent).toContain('showError');
    expect(jsContent).toContain('hideError');
  });
});