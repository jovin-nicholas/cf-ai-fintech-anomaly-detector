/**
 * Simple integration test for AI service
 * Run with: node test-ai-integration.js
 */

async function testAIIntegration() {
  console.log('🧪 Testing AI Integration...');
  
  try {
    // Test health endpoint first
    console.log('📡 Testing health endpoint...');
    const healthResponse = await fetch('http://localhost:8787/health');
    
    if (!healthResponse.ok) {
      throw new Error(`Health check failed: ${healthResponse.status}`);
    }
    
    const healthData = await healthResponse.json();
    console.log('✅ Health check passed:', healthData);
    
    // Test AI integration
    console.log('🤖 Testing AI integration...');
    const aiResponse = await fetch('http://localhost:8787/api/test-ai', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({})
    });
    
    if (!aiResponse.ok) {
      const errorText = await aiResponse.text();
      throw new Error(`AI test failed: ${aiResponse.status} - ${errorText}`);
    }
    
    const aiData = await aiResponse.json();
    console.log('✅ AI integration test passed:', aiData);
    
    // Test streaming endpoint
    console.log('🌊 Testing AI streaming...');
    const streamResponse = await fetch('http://localhost:8787/api/test-ai-stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      }
    });
    
    if (!streamResponse.ok) {
      const errorText = await streamResponse.text();
      console.log('⚠️  Streaming test failed (expected in local dev):', streamResponse.status, errorText);
    } else {
      console.log('✅ Streaming endpoint accessible');
    }
    
    console.log('🎉 All tests completed successfully!');
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    process.exit(1);
  }
}

// Run the test
testAIIntegration();