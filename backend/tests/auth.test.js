const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const app = require('../src/app');
const pool = require('../src/config/db');

let server;
let port;
let baseUrl;

test.before(() => {
    return new Promise((resolve) => {
        server = http.createServer(app);
        server.listen(0, () => {
            port = server.address().port;
            baseUrl = `http://localhost:${port}`;
            console.log(`Auth Test server running at ${baseUrl}`);
            resolve();
        });
    });
});

test.after(async () => {
    await pool.end();
    await new Promise((resolve) => {
        server.close(resolve);
    });
});

test('Authentication Flow Integration Test', async (t) => {
    const testUser = {
        fullName: 'Test User',
        email: `test_${Date.now()}@example.com`,
        phone: '1234567890',
        password: 'password123'
    };

    let demoOtp;

    await t.test('1. Send OTP for signup', async () => {
        const res = await fetch(`${baseUrl}/api/auth/otp/send`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: testUser.email,
                purpose: 'signup'
            })
        });

        assert.strictEqual(res.status, 200);
        const data = await res.json();
        assert.ok(data.demoOtp, 'Should return a demo OTP when SMTP settings are missing');
        demoOtp = data.demoOtp;
    });

    await t.test('2. Complete Signup with OTP', async () => {
        const res = await fetch(`${baseUrl}/api/auth/signup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                fullName: testUser.fullName,
                email: testUser.email,
                phone: testUser.phone,
                password: testUser.password,
                otp: demoOtp
            })
        });

        assert.strictEqual(res.status, 201);
        const data = await res.json();
        assert.strictEqual(data.message, 'Signup successful');
        assert.ok(data.token, 'Should return JWT token');
        assert.strictEqual(data.user.email, testUser.email);
    });

    await t.test('3. Prevent duplicate Signup', async () => {
        const res = await fetch(`${baseUrl}/api/auth/signup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                fullName: testUser.fullName,
                email: testUser.email,
                phone: testUser.phone,
                password: testUser.password,
                otp: demoOtp
            })
        });

        // OTP is consumed or email already exists - should fail with a client error
        assert.ok(res.status >= 400);
    });

    let loginOtp;

    await t.test('4. Send OTP for login', async () => {
        const res = await fetch(`${baseUrl}/api/auth/otp/send`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: testUser.email,
                purpose: 'login'
            })
        });

        assert.strictEqual(res.status, 200);
        const data = await res.json();
        assert.ok(data.demoOtp);
        loginOtp = data.demoOtp;
    });

    await t.test('5. Complete Login with OTP', async () => {
        const res = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                identifier: testUser.email,
                password: testUser.password,
                otp: loginOtp
            })
        });

        assert.strictEqual(res.status, 200);
        const data = await res.json();
        assert.strictEqual(data.message, 'Login successful');
        assert.ok(data.token);
        assert.strictEqual(data.user.email, testUser.email);
    });

    await t.test('6. Fail login with wrong password', async () => {
        const res = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                identifier: testUser.email,
                password: 'wrong_password',
                otp: loginOtp
            })
        });

        assert.strictEqual(res.status, 401);
    });
});
