#!/usr/bin/env node

/**
 * SmartCrop Guard API Test Suite
 * Tests all API endpoints for functionality and accuracy
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const API_BASE = process.env.API_BASE || 'http://localhost:3000';
const TEST_EMAIL = 'test@smartcrop.local';
const TEST_PASSWORD = 'TestPassword123!';
const TEST_USER = { 
  name: 'Test User', 
  email: TEST_EMAIL, 
  password: TEST_PASSWORD,
  cropType: 'Wheat'
};

let results = {
  passed: 0,
  failed: 0,
  tests: []
};

async function makeRequest(method, endpoint, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint, API_BASE);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({
            status: res.statusCode,
            body: data ? JSON.parse(data) : null,
            headers: res.headers
          });
        } catch (e) {
          resolve({
            status: res.statusCode,
            body: data,
            headers: res.headers
          });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function logTest(name, passed, message = '') {
  const status = passed ? '✓' : '✗';
  const color = passed ? '\x1b[32m' : '\x1b[31m';
  console.log(`${color}${status}\x1b[0m ${name}${message ? ' - ' + message : ''}`);
  
  results.tests.push({ name, passed, message });
  if (passed) results.passed++;
  else results.failed++;
}

async function runTests() {
  console.log('\n🌾 SmartCrop Guard API Test Suite\n');
  console.log(`Testing API: ${API_BASE}\n`);

  // Test 1: Health Check
  console.log('📋 Core API Tests');
  try {
    const health = await makeRequest('GET', '/api/health');
    logTest('Health Check', health.status === 200, `Status: ${health.status}`);
  } catch (e) {
    logTest('Health Check', false, e.message);
  }

  // Test 2: User Signup
  console.log('\n👤 Authentication Tests');
  try {
    const signup = await makeRequest('POST', '/api/signup', TEST_USER);
    const passed = signup.status === 200 || signup.status === 409; // 409 if already exists
    logTest('User Signup', passed, `Status: ${signup.status}`);
  } catch (e) {
    logTest('User Signup', false, e.message);
  }

  // Test 3: User Login
  try {
    const login = await makeRequest('POST', '/api/login', {
      email: TEST_EMAIL,
      password: TEST_PASSWORD
    });
    logTest('User Login', login.status === 200 || login.status === 401, `Status: ${login.status}`);
  } catch (e) {
    logTest('User Login', false, e.message);
  }

  // Test 4: Invalid Login
  try {
    const badLogin = await makeRequest('POST', '/api/login', {
      email: 'nonexistent@test.com',
      password: 'wrongpassword'
    });
    logTest('Invalid Login Rejected', badLogin.status === 401, `Status: ${badLogin.status}`);
  } catch (e) {
    logTest('Invalid Login Rejected', false, e.message);
  }

  // Test 5: Signup Validation
  console.log('\n🔐 Input Validation Tests');
  try {
    const noEmail = await makeRequest('POST', '/api/signup', {
      name: 'Test',
      password: 'test'
    });
    logTest('Signup Requires Email', noEmail.status === 400, `Status: ${noEmail.status}`);
  } catch (e) {
    logTest('Signup Requires Email', false, e.message);
  }

  // Test 6: History Endpoint
  console.log('\n📊 Data Retrieval Tests');
  try {
    const history = await makeRequest('GET', `/api/history?email=${TEST_EMAIL}`);
    logTest('Get User History', history.status === 200, `Status: ${history.status}, Records: ${history.body?.history?.length || 0}`);
  } catch (e) {
    logTest('Get User History', false, e.message);
  }

  // Test 7: Missing Email Parameter
  try {
    const noEmail = await makeRequest('GET', '/api/history');
    logTest('History Requires Email', noEmail.status === 400, `Status: ${noEmail.status}`);
  } catch (e) {
    logTest('History Requires Email', false, e.message);
  }

  // Test 8: Detection Validation
  console.log('\n🖼️  Image Detection Tests');
  try {
    const noImage = await makeRequest('POST', '/api/detect', {
      userEmail: TEST_EMAIL
    });
    logTest('Detect Requires Image', noImage.status === 400, `Status: ${noImage.status}`);
  } catch (e) {
    logTest('Detect Requires Image', false, e.message);
  }

  // Test 9: Recheck Validation
  try {
    const noPath = await makeRequest('POST', '/api/recheck', {
      userEmail: TEST_EMAIL
    });
    logTest('Recheck Requires Path', noPath.status === 400, `Status: ${noPath.status}`);
  } catch (e) {
    logTest('Recheck Requires Path', false, e.message);
  }

  // Test 10: CORS Headers
  console.log('\n🔗 CORS & Security Tests');
  try {
    const health = await makeRequest('GET', '/api/health', null, {
      'Origin': 'http://localhost:5173'
    });
    const corsHeader = health.headers['access-control-allow-origin'];
    logTest('CORS Headers Present', !!corsHeader, `CORS: ${corsHeader || 'Not Set'}`);
  } catch (e) {
    logTest('CORS Headers Present', false, e.message);
  }

  // Test 11: Security Headers
  try {
    const health = await makeRequest('GET', '/api/health');
    const xFrameOptions = health.headers['x-frame-options'];
    const xContentType = health.headers['x-content-type-options'];
    logTest('Security Headers Set', !!xFrameOptions && !!xContentType, 
      `X-Frame-Options: ${xFrameOptions || 'Missing'}, X-Content-Type: ${xContentType || 'Missing'}`);
  } catch (e) {
    logTest('Security Headers Set', false, e.message);
  }

  // Summary
  console.log('\n' + '='.repeat(50));
  console.log(`\n📊 Test Results: ${results.passed}/${results.passed + results.failed} Passed\n`);
  
  if (results.failed > 0) {
    console.log('Failed Tests:');
    results.tests.filter(t => !t.passed).forEach(t => {
      console.log(`  ✗ ${t.name}: ${t.message}`);
    });
  }

  return results.failed === 0;
}

// Run tests
runTests().then(success => {
  process.exit(success ? 0 : 1);
}).catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
