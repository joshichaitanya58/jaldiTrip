const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const app = require('../src/app');
const pool = require('../src/config/db');

let server;
let port;
let baseUrl;
let token;
let user2Token;

test.before(async () => {
    // 1. Start Server
    await new Promise((resolve) => {
        server = http.createServer(app);
        server.listen(0, () => {
            port = server.address().port;
            baseUrl = `http://localhost:${port}`;
            console.log(`Booking Test server running at ${baseUrl}`);
            resolve();
        });
    });

    // 2. Register and Authenticate User 1
    const user1Email = `user1_${Date.now()}@example.com`;
    const otpRes1 = await fetch(`${baseUrl}/api/auth/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user1Email, purpose: 'signup' })
    });
    const otpData1 = await otpRes1.json();
    
    const signupRes1 = await fetch(`${baseUrl}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            fullName: 'User One',
            email: user1Email,
            phone: '1111111111',
            password: 'password123',
            otp: otpData1.demoOtp
        })
    });
    const signupData1 = await signupRes1.json();
    token = signupData1.token;

    // 3. Register and Authenticate User 2
    const user2Email = `user2_${Date.now()}@example.com`;
    const otpRes2 = await fetch(`${baseUrl}/api/auth/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user2Email, purpose: 'signup' })
    });
    const otpData2 = await otpRes2.json();

    const signupRes2 = await fetch(`${baseUrl}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            fullName: 'User Two',
            email: user2Email,
            phone: '2222222222',
            password: 'password123',
            otp: otpData2.demoOtp
        })
    });
    const signupData2 = await signupRes2.json();
    user2Token = signupData2.token;
});

test.after(async () => {
    await pool.end();
    await new Promise((resolve) => {
        server.close(resolve);
    });
});

test('Booking & Seat Safety Integration Test', async (t) => {
    let booking1Id;

    await t.test('1. Create flight booking with a female passenger in seat 12B', async () => {
        const res = await fetch(`${baseUrl}/api/bookings`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
                bookingType: 'flights',
                details: {
                    id: 'FLIGHT-101',
                    name: 'Air India',
                    provider: 'Air India',
                    route: 'DEL -> BOM',
                    departureDate: '2027-10-10',
                    total: 5000,
                    passengers: [
                        { name: 'Female Passenger', age: 30, gender: 'F', seat: '12B', documentNo: 'DOC123' }
                    ]
                }
            })
        });

        assert.strictEqual(res.status, 201);
        const data = await res.json();
        assert.strictEqual(data.message, 'Booking created successfully');
        assert.ok(data.booking.id);
        booking1Id = data.booking.id;

        // Verify status in DB is pending or confirmed (controller creates as pending, model inserts it)
        const [rows] = await pool.query('SELECT status FROM bookings WHERE id = ?', [booking1Id]);
        assert.ok(['pending', 'confirmed'].includes(rows[0].status));
    });

    await t.test('2. Attempt to book adjacent seat 12A with a Male passenger (should FAIL due to female safety rule)', async () => {
        const res = await fetch(`${baseUrl}/api/bookings`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${user2Token}`
            },
            body: JSON.stringify({
                bookingType: 'flights',
                details: {
                    id: 'FLIGHT-101',
                    name: 'Air India',
                    provider: 'Air India',
                    route: 'DEL -> BOM',
                    departureDate: '2027-10-10',
                    total: 5000,
                    passengers: [
                        { name: 'Male Passenger', age: 28, gender: 'M', seat: '12A', documentNo: 'DOC999' }
                    ]
                }
            })
        });

        // Should return 409 Conflict due to female safety rule
        assert.strictEqual(res.status, 409);
        const data = await res.json();
        assert.ok(data.message.includes('female passenger safety rule'));
    });

    await t.test('3. Book adjacent seat 12A with another Female passenger (should SUCCEED)', async () => {
        const res = await fetch(`${baseUrl}/api/bookings`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${user2Token}`
            },
            body: JSON.stringify({
                bookingType: 'flights',
                details: {
                    id: 'FLIGHT-101',
                    name: 'Air India',
                    provider: 'Air India',
                    route: 'DEL -> BOM',
                    departureDate: '2027-10-10',
                    total: 5000,
                    passengers: [
                        { name: 'Another Female Passenger', age: 26, gender: 'F', seat: '12A', documentNo: 'DOC888' }
                    ]
                }
            })
        });

        assert.strictEqual(res.status, 201);
        const data = await res.json();
        assert.strictEqual(data.message, 'Booking created successfully');
    });

    await t.test('4. Cancel Booking 1 and Verify Refund Status', async () => {
        // Request cancellation
        const cancelRes = await fetch(`${baseUrl}/api/bookings/${booking1Id}/cancel`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        assert.strictEqual(cancelRes.status, 200);
        const cancelData = await cancelRes.json();
        assert.strictEqual(cancelData.message, 'Cancellation request created successfully');
        assert.strictEqual(cancelData.refundStatus, 'requested');

        // Check refund status endpoint
        const refundRes = await fetch(`${baseUrl}/api/bookings/${booking1Id}/refund`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        assert.strictEqual(refundRes.status, 200);
        const refundData = await refundRes.json();
        assert.strictEqual(refundData.status, 'requested');
        assert.strictEqual(refundData.amount, 5000);
    });
});
