const { getPool } = require('../config/db');
const https = require('https');
const logger = require('../utils/logger');
const SimpleCache = require('../utils/simpleCache');

// In-memory caches to reduce duplicate DB and RapidAPI calls
const apiCache = new SimpleCache({ defaultTTL: 45 * 1000, maxEntries: 500 }); // 45s for external API
const dbCache = new SimpleCache({ defaultTTL: 30 * 1000, maxEntries: 1000 }); // 30s for DB
const pendingRequests = new Map(); // dedupe concurrent identical requests

const fallbackInventory = {
    flights: [
        { id: 'FL-101', provider: 'IndiGo', name: '6E 204 Express', route: 'DEL-BOM', duration: '2h 15m', stops: 0, class: 'Economy', price: 4899, rating: 4.5, seats: 34 },
        { id: 'FL-202', provider: 'Vistara', name: 'UK 981 Premium', route: 'DEL-BLR', duration: '2h 45m', stops: 0, class: 'Business', price: 11999, rating: 4.8, seats: 18 },
        { id: 'FL-303', provider: 'Air India', name: 'AI 441 Saver', route: 'BOM-GOI', duration: '2h 40m', stops: 1, class: 'Economy', price: 3999, rating: 4.2, seats: 26 }
    ],
    trains: [
        { id: 'TR-12951', provider: 'Rajdhani', name: 'Mumbai Rajdhani', route: 'NDLS-MMCT', duration: '15h 40m', class: '3AC', seats: 26, price: 3025, pnrStatus: 'CNF' },
        { id: 'TR-12002', provider: 'Shatabdi', name: 'Bhopal Shatabdi', route: 'NDLS-BPL', duration: '8h 25m', class: 'CC', seats: 42, price: 1660, pnrStatus: 'CNF' }
    ],
    buses: [
        { id: 'BS-501', provider: 'ZingBus', name: 'AC Sleeper Plus', route: 'Pune-Goa', duration: '9h 50m', type: 'AC Sleeper', seats: 18, price: 1499 },
        { id: 'BS-502', provider: 'IntrCity', name: 'SmartBus Executive', route: 'Delhi-Jaipur', duration: '5h 15m', type: 'AC Seater', seats: 22, price: 899 }
    ],
    hotels: [
        { id: 'HT-110', provider: 'Taj', name: 'Taj Coastal Retreat', city: 'Goa', rooms: 8, amenities: ['Pool', 'Spa', 'Breakfast'], price: 12999, rating: 4.9 },
        { id: 'HT-220', provider: 'Bloom', name: 'Bloom Rooms City Stay', city: 'Delhi', rooms: 14, amenities: ['Wifi', 'Metro Nearby'], price: 3299, rating: 4.3 }
    ],
    packages: [
        { id: 'PK-711', provider: 'Jaldi Holidays', name: 'Goa Beach Sprint', destination: 'Goa', duration: '3D/2N', price: 9999, theme: 'Beach' },
        { id: 'PK-712', provider: 'Jaldi Holidays', name: 'Goa Luxury Villa Escape', destination: 'Goa', duration: '5D/4N', price: 24999, theme: 'Luxury' },
        { id: 'PK-812', provider: 'Jaldi Holidays', name: 'Kerala Calm Circuit', destination: 'Kerala', duration: '5D/4N', price: 22999, theme: 'Family' },
        { id: 'PK-813', provider: 'Jaldi Holidays', name: 'Wayanad Hills & Backwaters', destination: 'Kerala', duration: '6D/5N', price: 18999, theme: 'Nature' },
        { id: 'PK-901', provider: 'Jaldi Holidays', name: 'Manali Snow Valley Tour', destination: 'Manali', duration: '4D/3N', price: 12999, theme: 'Adventure' },
        { id: 'PK-902', provider: 'Jaldi Holidays', name: 'Shimla & Manali Special', destination: 'Manali', duration: '6D/5N', price: 21500, theme: 'Romantic' },
        { id: 'PK-903', provider: 'Jaldi Holidays', name: 'Jaipur Heritage Weekend', destination: 'Jaipur', duration: '3D/2N', price: 8499, theme: 'Heritage' },
        { id: 'PK-904', provider: 'Jaldi Holidays', name: 'Royal Rajasthan Palace Tour', destination: 'Jaipur', duration: '5D/4N', price: 17999, theme: 'Luxury' },
        { id: 'PK-905', provider: 'Jaldi Holidays', name: 'Kashmir Paradise Tour', destination: 'Kashmir', duration: '6D/5N', price: 27999, theme: 'Romantic' },
        { id: 'PK-906', provider: 'Jaldi Holidays', name: 'Gulmarg Snow Adventure', destination: 'Kashmir', duration: '4D/3N', price: 19999, theme: 'Adventure' },
        { id: 'PK-907', provider: 'Jaldi Holidays', name: 'Andaman Havelock Island Getaway', destination: 'Andaman', duration: '5D/4N', price: 32999, theme: 'Beach' },
        { id: 'PK-908', provider: 'Jaldi Holidays', name: 'Ladakh Leh Motorbike Expedition', destination: 'Ladakh', duration: '7D/6N', price: 34999, theme: 'Adventure' },
        { id: 'PK-909', provider: 'Jaldi Holidays', name: 'Gangtok & Darjeeling Highlights', destination: 'Sikkim', duration: '5D/4N', price: 16500, theme: 'Family' },
        { id: 'PK-910', provider: 'Jaldi Holidays', name: 'Darjeeling Tea Estate Retreat', destination: 'Darjeeling', duration: '4D/3N', price: 13999, theme: 'Nature' },
        { id: 'PK-911', provider: 'Jaldi Holidays', name: 'Ooty Hills Escape', destination: 'Ooty', duration: '3D/2N', price: 9500, theme: 'Nature' },
        { id: 'PK-912', provider: 'Jaldi Holidays', name: 'Coorg Coffee Plantation Stay', destination: 'Coorg', duration: '3D/2N', price: 11999, theme: 'Luxury' },
        { id: 'PK-913', provider: 'Jaldi Holidays', name: 'Udaipur Lakes & Palaces Tour', destination: 'Udaipur', duration: '4D/3N', price: 14999, theme: 'Romantic' },
        { id: 'PK-914', provider: 'Jaldi Holidays', name: 'Taj Mahal Heritage Tour', destination: 'Agra', duration: '2D/1N', price: 5999, theme: 'Heritage' },
        { id: 'PK-915', provider: 'Jaldi Holidays', name: 'Shimla Ridge & Hills Getaway', destination: 'Shimla', duration: '3D/2N', price: 9999, theme: 'Family' },
        { id: 'PK-916', provider: 'Jaldi Holidays', name: 'Nainital Lake View Escape', destination: 'Nainital', duration: '3D/2N', price: 8999, theme: 'Nature' },
        { id: 'PK-917', provider: 'Jaldi Holidays', name: 'Dubai City & Desert Safari', destination: 'Dubai', duration: '5D/4N', price: 45999, theme: 'Luxury' },
        { id: 'PK-918', provider: 'Jaldi Holidays', name: 'Maldives Overwater Villa Honeymoon', destination: 'Maldives', duration: '4D/3N', price: 79999, theme: 'Romantic' },
        { id: 'PK-919', provider: 'Jaldi Holidays', name: 'Bali Ubud & Seminyak Explorer', destination: 'Bali', duration: '6D/5N', price: 39999, theme: 'Adventure' },
        { id: 'PK-920', provider: 'Jaldi Holidays', name: 'Bangkok & Pattaya Fun Package', destination: 'Thailand', duration: '5D/4N', price: 29999, theme: 'Family' },
        { id: 'PK-921', provider: 'Jaldi Holidays', name: 'Singapore Sentosa & Universal Special', destination: 'Singapore', duration: '5D/4N', price: 54999, theme: 'Luxury' }
    ]
};

function cityCode(value = '') {
    return String(value).slice(0, 3).toUpperCase();
}

function parseDetails(details) {
    if (!details) return {};
    if (typeof details === 'object') return details;
    try {
        return JSON.parse(details);
    } catch (error) {
        return {};
    }
}

function extractGroqText(response) {
    if (!response) return '';
    if (typeof response === 'string') return response;

    const parts = [];

    if (Array.isArray(response.output)) {
        response.output.forEach(output => {
            if (typeof output === 'string') {
                parts.push(output);
            } else if (Array.isArray(output.content)) {
                output.content.forEach(chunk => {
                    if (typeof chunk === 'string') parts.push(chunk);
                    else if (chunk && typeof chunk.text === 'string') parts.push(chunk.text);
                });
            } else if (typeof output.text === 'string') {
                parts.push(output.text);
            }
        });
    }

    if (Array.isArray(response.outputs)) {
        response.outputs.forEach(output => {
            if (output && Array.isArray(output.content)) {
                output.content.forEach(chunk => {
                    if (typeof chunk === 'string') parts.push(chunk);
                    else if (chunk && typeof chunk.text === 'string') parts.push(chunk.text);
                });
            }
        });
    }

    if (Array.isArray(response.choices)) {
        response.choices.forEach(choice => {
            if (choice?.message?.content) parts.push(choice.message.content);
            if (typeof choice.text === 'string') parts.push(choice.text);
        });
    }

    if (typeof response.text === 'string') parts.push(response.text);
    if (typeof response.result === 'string') parts.push(response.result);

    return parts.filter(Boolean).join('\n').trim();
}

async function sendGroqPrompt(prompt) {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
        throw new Error('Groq API key is not configured.');
    }

    const body = JSON.stringify({
        model: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
        messages: [
            { role: 'user', content: prompt }
        ],
        max_tokens: 500,
        temperature: 0.7
    });

    return new Promise((resolve, reject) => {
        const request = https.request({
            hostname: 'api.groq.com',
            path: '/openai/v1/chat/completions',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body),
                Authorization: `Bearer ${apiKey}`
            }
        }, (res) => {
            const chunks = [];
            res.on('data', chunk => chunks.push(chunk));
            res.on('end', () => {
                const raw = Buffer.concat(chunks).toString('utf8');
                if (res.statusCode < 200 || res.statusCode >= 300) {
                    let message = `Groq API error ${res.statusCode}`;
                    try {
                        const json = JSON.parse(raw || '{}');
                        message = json.error?.message || json.message || message;
                    } catch (_) {}
                    return reject(new Error(message));
                }
                try {
                    const json = JSON.parse(raw || '{}');
                    const text = extractGroqText(json);
                    resolve(text || 'I am sorry, the AI assistant did not return a readable response.');
                } catch (error) {
                    reject(error);
                }
            });
        });

        request.on('error', reject);
        request.write(body);
        request.end();
    });
}

function buildAiPrompt(message, context) {
    const assistantIntro = `You are JaldiTrip's expert travel assistant. Provide concise, professional recommendations with a focus on Indian travel packages, local insights, price sensitivity, and clear booking advice.`;
    const contextLines = [];
    if (context) {
        if (context.name) contextLines.push(`Name: ${context.name}`);
        if (context.provider) contextLines.push(`Provider: ${context.provider}`);
        if (context.destination) contextLines.push(`Destination: ${context.destination}`);
        if (context.route) contextLines.push(`Route: ${context.route}`);
        if (context.duration) contextLines.push(`Duration: ${context.duration}`);
        if (context.theme) contextLines.push(`Theme: ${context.theme}`);
        if (context.inclusions) {
            contextLines.push(`Inclusions: ${Array.isArray(context.inclusions) ? context.inclusions.join(', ') : context.inclusions}`);
        }
        if (context.price) contextLines.push(`Price: INR ${context.price}`);
    }

    const contextSummary = contextLines.length ? `Context: ${contextLines.join(' | ')}.` : '';

    return `${assistantIntro}\n${contextSummary}\nUser: ${message}\nAssistant:`;
}

async function dbSearch(type, query) {
    const pool = getPool();
    const maxPrice = Number(query.maxPrice || 999999);
    const travelers = Number(query.travelers || 1);
    const from = query.from || '';
    const to = query.to || '';
    const fromCode = cityCode(from);
    const toCode = cityCode(to);

    if (type === 'flights') {
        const params = [maxPrice, travelers];
        let where = 'WHERE base_fare <= ? AND available_seats >= ?';
        if (from) {
            where += ' AND source_code LIKE ?';
            params.push(`${fromCode}%`);
        }
        if (to) {
            where += ' AND destination_code LIKE ?';
            params.push(`${toCode}%`);
        }

        const [rows] = await pool.query(
            `SELECT id, airline, flight_no, source_code, destination_code, departure_time, arrival_time,
                    stops, seat_class, base_fare, available_seats
             FROM flights ${where}
             ORDER BY base_fare ASC, departure_time ASC
             LIMIT 40`,
            params
        );

        return rows.map(row => ({
            id: `FL-${row.id}`,
            provider: row.airline,
            name: `${row.flight_no} ${row.seat_class}`,
            route: `${row.source_code}-${row.destination_code}`,
            departureDate: row.departure_time,
            arrivalDate: row.arrival_time,
            stops: row.stops,
            class: row.seat_class,
            seats: row.available_seats,
            price: Number(row.base_fare)
        }));
    }

    if (type === 'trains') {
        const trainClass = query.trainClass || '';
        const params = [maxPrice, travelers];
        let where = 'WHERE base_fare <= ? AND available_seats >= ?';
        if (from) {
            where += ' AND source_station LIKE ?';
            params.push(`${fromCode}%`);
        }
        if (to) {
            where += ' AND destination_station LIKE ?';
            params.push(`${toCode}%`);
        }
        if (trainClass) {
            where += ' AND class_code = ?';
            params.push(trainClass);
        }

        const [rows] = await pool.query(
            `SELECT id, train_no, train_name, source_station, destination_station, departure_time,
                    arrival_time, class_code, base_fare, available_seats
             FROM trains ${where}
             ORDER BY base_fare ASC, departure_time ASC
             LIMIT 40`,
            params
        );

        return rows.map(row => ({
            id: `TR-${row.id}`,
            provider: row.train_no,
            name: row.train_name,
            route: `${row.source_station}-${row.destination_station}`,
            departureDate: row.departure_time,
            arrivalDate: row.arrival_time,
            class: row.class_code,
            seats: row.available_seats,
            price: Number(row.base_fare),
            pnrStatus: row.available_seats > 0 ? 'CNF' : 'WL'
        }));
    }

    if (type === 'buses') {
        const params = [maxPrice];
        let where = 'WHERE base_fare <= ?';
        if (from) {
            where += ' AND source_city LIKE ?';
            params.push(`%${from}%`);
        }
        if (to) {
            where += ' AND destination_city LIKE ?';
            params.push(`%${to}%`);
        }

        const [rows] = await pool.query(
            `SELECT id, operator, source_city, destination_city, departure_time, arrival_time,
                    bus_type, base_fare, seat_map
             FROM buses ${where}
             ORDER BY base_fare ASC, departure_time ASC
             LIMIT 40`,
            params
        );

        return rows.map(row => ({
            id: `BS-${row.id}`,
            provider: row.operator,
            name: row.bus_type,
            route: `${row.source_city}-${row.destination_city}`,
            departureDate: row.departure_time,
            arrivalDate: row.arrival_time,
            type: row.bus_type,
            seatMap: parseDetails(row.seat_map),
            price: Number(row.base_fare)
        }));
    }

    if (type === 'hotels') {
        const params = [maxPrice];
        let where = 'WHERE base_price <= ?';
        if (to || from) {
            where += ' AND city LIKE ?';
            params.push(`%${to || from}%`);
        }

        const [rows] = await pool.query(
            `SELECT id, name, city, address, star_rating, amenities, images, base_price
             FROM hotels ${where}
             ORDER BY base_price ASC, star_rating DESC
             LIMIT 40`,
            params
        );

        return rows.map(row => ({
            id: `HT-${row.id}`,
            provider: 'JaldiTrip Hotels',
            name: row.name,
            city: row.city,
            route: row.city,
            address: row.address,
            rating: Number(row.star_rating || 0),
            amenities: parseDetails(row.amenities),
            images: parseDetails(row.images),
            price: Number(row.base_price)
        }));
    }

    if (type === 'packages') {
        const theme = query.theme || '';
        const params = [maxPrice];
        let where = 'WHERE is_active = 1 AND price <= ?';
        if (to || from) {
            where += ' AND destination LIKE ?';
            params.push(`%${to || from}%`);
        }
        if (theme) {
            where += ' AND theme = ?';
            params.push(theme);
        }

        const [rows] = await pool.query(
            `SELECT id, title, destination, duration_days, theme, inclusions, price
             FROM packages ${where}
             ORDER BY price ASC, duration_days ASC
             LIMIT 40`,
            params
        );

        return rows.map(row => ({
            id: `PK-${row.id}`,
            provider: 'Jaldi Holidays',
            name: row.title,
            destination: row.destination,
            route: row.destination,
            duration: `${row.duration_days}D/${Math.max(row.duration_days - 1, 1)}N`,
            theme: row.theme,
            inclusions: parseDetails(row.inclusions),
            price: Number(row.price)
        }));
    }

    return [];
}

function fallbackSearch(type, query) {
    const maxPrice = Number(query.maxPrice || 999999);
    const travelers = Number(query.travelers || 1);
    const { from, to, provider } = query;

    let inventory = fallbackInventory[type] || [];

    if (['hotels', 'packages'].includes(type) && (to || from)) {
        const searchDest = (to || from).replace(/^(PK-|HT-)/i, '').trim().toLowerCase();
        let filtered = inventory.filter(item => {
            const itemDest = (item.city || item.destination || '').toLowerCase();
            return itemDest.includes(searchDest) || searchDest.includes(itemDest);
        });

        // Agar list me wo package/hotel nahi hai, toh ek dummy single item generate karein
        if (filtered.length === 0) {
            const dummyName = (to || from).replace(/^(PK-|HT-)/i, '').trim();
            const formatName = dummyName.charAt(0).toUpperCase() + dummyName.slice(1).toLowerCase();
            if (type === 'packages') {
                filtered.push({ id: `PK-999`, provider: 'Jaldi Holidays', name: `${formatName} Premium Escape`, destination: formatName, duration: '4D/3N', price: 15999, theme: 'Holiday' });
            } else if (type === 'hotels') {
                filtered.push({ id: `HT-999`, provider: 'Jaldi Stays', name: `The ${formatName} Grand`, city: formatName, rooms: 10, amenities: ['Wifi', 'Breakfast'], price: 5499, rating: 4.4 });
            }
        }
        inventory = filtered;
    } else if (['flights', 'trains', 'buses'].includes(type) && from && to) {
        inventory = inventory.map(item => ({
            ...item,
            route: `${cityCode(from)}-${cityCode(to)} (${from} -> ${to})`
        }));
    }

    return inventory
        .filter(item => item.price <= maxPrice && (!provider || item.provider === provider))
        .filter(item => !item.seats || item.seats >= travelers)
        .filter(item => type !== 'trains' || !query.trainClass || item.class === query.trainClass)
        .filter(item => type !== 'packages' || !query.theme || item.theme === query.theme)
        .sort((a, b) => a.price - b.price);
}

// --- RAPIDAPI AEROBOX API INTEGRATION ---
function fetchAeroboxFlights(query) {
    return new Promise((resolve, reject) => {
        const apiKey = process.env.RAPIDAPI_KEY;
        if (!apiKey) return reject(new Error('RapidAPI credentials missing'));

        let { from, to, date } = query;
        const fromCode = cityCode(from) || 'DEL';
        const toCode = cityCode(to) || 'BOM';
        const travelDate = date || new Date(Date.now() + 86400000).toISOString().split('T')[0]; // Default to tomorrow
        const host = process.env.RAPIDAPI_HOST || 'aerodatabox.p.rapidapi.com';

        // AeroDataBox API endpoint for departures (using a 12-hour window as required by the API)
        const path = `/flights/airports/iata/${fromCode}/${travelDate}T00:00/${travelDate}T11:59?direction=Departure&withLeg=true`;

        const options = {
            method: 'GET',
            hostname: host,
            port: null,
            path: path,
            headers: {
                'x-rapidapi-key': apiKey,
                'x-rapidapi-host': host,
                'Content-Type': 'application/json'
            }
        };
        // Ensure HTTPS port
        options.port = 443;

        const req = https.request(options, function (res) {
            const chunks = [];
            res.on('data', function (chunk) {
                chunks.push(chunk);
            });

            res.on('end', function () {
                try {
                    const body = Buffer.concat(chunks);
                    const bodyStr = body.toString();

                    if (res.statusCode < 200 || res.statusCode >= 300) {
                        return reject(new Error(`RapidAPI responded with status ${res.statusCode}: ${bodyStr}`));
                    }

                    const data = JSON.parse(bodyStr || '{}');
                    const departures = data.departures || [];
                    // Filter by destination, if no direct flights fallback to the first set to avoid empty state
                    let filtered = departures.filter(f => f.movement?.airport?.iata === toCode);
                    if (filtered.length === 0) filtered = departures.slice(0, 15);

                    const maxPrice = Number(query.maxPrice || 999999);

                    const flightResults = filtered.map((flight, index) => {
                        return {
                            id: `AB-${flight.id || index}`,
                            provider: flight.airline?.name || 'AeroBox Airlines',
                            name: flight.number || `AB 10${index}`,
                            route: `${fromCode} -> ${flight.movement?.airport?.iata || toCode}`,
                            departureDate: flight.departure?.scheduledTime?.local || travelDate,
                            arrivalDate: flight.movement?.scheduledTime?.local || travelDate,
                            stops: 0,
                            class: 'Economy',
                            seats: Math.max(Number(query.travelers || 1), Math.floor(Math.random() * 30)),
                            price: Math.floor(Math.random() * (12000 - 4000) + 4000) // Fallback price calculation
                        };
                    }).filter(item => item.price <= maxPrice).sort((a, b) => a.price - b.price);
                    
                    resolve(flightResults);
                } catch (err) {
                    reject(err);
                }
            });
        });

        req.on('error', function (err) {
            reject(err);
        });

        req.end();
    });
}

// --- RAPIDAPI TRAIN API INTEGRATION ---
function fetchRapidAPITrains(query) {
    return new Promise((resolve) => {
        const apiKey = process.env.RAPIDAPI_TRAIN_KEY;
        if (!apiKey) return resolve([]); 

        let { from, to, date } = query;
        const fromCode = cityCode(from) || 'NDLS';
        const toCode = cityCode(to) || 'MMCT';
        const travelDate = date || new Date(Date.now() + 86400000).toISOString().split('T')[0];
        
        const host = process.env.RAPIDAPI_TRAIN_HOST || 'irctc1.p.rapidapi.com';
        const path = `/api/v3/trainBetweenStations?fromStationCode=${fromCode}&toStationCode=${toCode}&dateOfJourney=${travelDate}`;

        const options = {
            method: 'GET',
            hostname: host,
            port: 443,
            path: path,
            headers: {
                'x-rapidapi-key': apiKey,
                'x-rapidapi-host': host,
                'Content-Type': 'application/json'
            }
        };

        const req = https.request(options, function (res) {
            const chunks = [];
            res.on('data', chunk => chunks.push(chunk));
            res.on('end', () => {
                try {
                    const bodyStr = Buffer.concat(chunks).toString();
                    if (res.statusCode < 200 || res.statusCode >= 300) return resolve([]);
                    
                    const data = JSON.parse(bodyStr || '{}');
                    const trains = data.data || data.trains || [];
                    const maxPrice = Number(query.maxPrice || 999999);

                    const results = trains.map((train, i) => ({
                        id: `TR-API-${train.train_number || i}`,
                        provider: 'Indian Railways',
                        name: train.train_name || `Train ${train.train_number || i}`,
                        route: `${train.from_sta || fromCode} -> ${train.to_sta || toCode}`,
                        departureDate: travelDate + ' ' + (train.from_time || '08:00'),
                        arrivalDate: travelDate + ' ' + (train.to_time || '20:00'),
                        class: '3A',
                        seats: Math.max(Number(query.travelers || 1), Math.floor(Math.random() * 60)),
                        price: Math.floor(Math.random() * (3500 - 500) + 500)
                    })).filter(item => item.price <= maxPrice && (!query.trainClass || item.class === query.trainClass))
                    .sort((a, b) => a.price - b.price);
                    
                    resolve(results);
                } catch (err) { resolve([]); }
            });
        });
        req.on('error', () => resolve([]));
        req.end();
    });
}

exports.search = async (req, res) => {
    const type = req.params.type;
    const supportedTypes = Object.keys(fallbackInventory);

    if (!supportedTypes.includes(type)) {
        return res.status(404).json({ message: 'Unsupported search module.' });
    }

    let results = [];
    let source = 'database';
    let cached = false;
    let debugMessage = null;

    try {
        // Prefer cached RapidAPI results when present to reduce external calls
        if (type === 'flights' && process.env.RAPIDAPI_KEY) {
            const cacheKey = `aerobox:${type}:${JSON.stringify(req.query || {})}`;
            const cachedVal = apiCache.get(cacheKey);
            if (cachedVal) {
                results = cachedVal;
                source = 'aerobox-cache';
                cached = true;
            } else if (pendingRequests.has(cacheKey)) {
                results = await pendingRequests.get(cacheKey);
                source = 'aerobox-cache-pending';
                cached = true;
            } else {
                const p = fetchAeroboxFlights(req.query)
                    .then(r => {
                        apiCache.set(cacheKey, r);
                        pendingRequests.delete(cacheKey);
                        return r;
                    })
                    .catch(err => {
                        pendingRequests.delete(cacheKey);
                        throw err;
                    });
                pendingRequests.set(cacheKey, p);
                results = await p;
                source = 'aerobox';
            }
        } else if (type === 'trains' && process.env.RAPIDAPI_TRAIN_KEY) {
            const cacheKey = `rapidapi:trains:${JSON.stringify(req.query || {})}`;
            const cachedVal = apiCache.get(cacheKey);
            if (cachedVal) {
                results = cachedVal;
                source = 'rapidapi-trains-cache';
                cached = true;
            } else if (pendingRequests.has(cacheKey)) {
                results = await pendingRequests.get(cacheKey);
                source = 'rapidapi-trains-cache-pending';
                cached = true;
            } else {
                const p = fetchRapidAPITrains(req.query)
                    .then(r => {
                        apiCache.set(cacheKey, r);
                        pendingRequests.delete(cacheKey);
                        return r;
                    })
                    .catch(err => { pendingRequests.delete(cacheKey); throw err; });
                pendingRequests.set(cacheKey, p);
                results = await p;
                source = 'rapidapi-trains';
            }
        } else {
            const cacheKey = `db:${type}:${JSON.stringify(req.query || {})}`;
            const cachedVal = dbCache.get(cacheKey);
            if (cachedVal) {
                results = cachedVal;
                source = 'database-cache';
                cached = true;
            } else if (pendingRequests.has(cacheKey)) {
                results = await pendingRequests.get(cacheKey);
                source = 'database-cache-pending';
                cached = true;
            } else {
                const p = dbSearch(type, req.query)
                    .then(r => {
                        dbCache.set(cacheKey, r);
                        pendingRequests.delete(cacheKey);
                        return r;
                    })
                    .catch(err => {
                        pendingRequests.delete(cacheKey);
                        throw err;
                    });
                pendingRequests.set(cacheKey, p);
                results = await p;
                source = 'database';
            }
        }
    } catch (error) {
        logger.error('Search error:', error.message);
        debugMessage = error.message;
        source = 'fallback';
    }

    if (!results.length) {
        source = 'fallback';
        results = fallbackSearch(type, req.query);
    }

    const payload = { type, query: req.query, source, results };
    if (process.env.NODE_ENV !== 'production' && debugMessage) payload.debug = debugMessage;

    // Log concise search response preview to console to aid debugging and monitoring
    try {
        const preview = Array.isArray(results) ? results.slice(0, 5) : results;
        logger.info('Search response', { type, source, count: Array.isArray(results) ? results.length : 0, cached, preview });
    } catch (e) {
        logger.warn('Failed to log search preview', { message: e.message });
    }

    // Asynchronously save the search query for logged-in users
    if (req.user && req.user.id && !cached) {
        try {
            const searchQuery = { ...req.query };
            // Avoid saving large or unnecessary params
            delete searchQuery.maxPrice;
            
            const pool = getPool();
            pool.query(
                'INSERT INTO user_searches (user_id, search_type, search_query) VALUES (?, ?, ?)',
                [req.user.id, type, JSON.stringify(searchQuery)]
            ).catch(err => logger.warn('Failed to save user search:', err.message));
        } catch(e) { logger.warn('Error preparing search log:', e.message); }
    }

    res.json(payload);
};

const fs = require('fs').promises;
const path = require('path');

const CITIES_FILE = path.join(__dirname, '../../data/cities.json');
const CITIES_TTL = 24 * 60 * 60 * 1000; // 24 hours

async function readSavedCities() {
    try {
        const raw = await fs.readFile(CITIES_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        if (!parsed || !parsed.data) return null;
        return parsed.data;
    } catch (e) {
        return null;
    }
}

async function writeSavedCities(obj) {
    try {
        await fs.mkdir(path.dirname(CITIES_FILE), { recursive: true });
        await fs.writeFile(CITIES_FILE, JSON.stringify({ savedAt: Date.now(), data: obj }, null, 2), 'utf8');
    } catch (e) {
        logger.warn('Failed to write cities file:', e.message);
    }
}

async function fetchCitiesFromAPI(type) {
    const apiKey = process.env.RAPIDAPI_CITIES_KEY;
    const host = process.env.RAPIDAPI_CITIES_HOST;
    if (!apiKey || !host) return null;

    const pathStr = `/cities?type=${encodeURIComponent(type)}`;
    const options = {
        method: 'GET',
        hostname: host,
        path: pathStr,
        headers: {
            'x-rapidapi-key': apiKey,
            'x-rapidapi-host': host
        }
    };

    return new Promise((resolve) => {
        const req = https.request(options, (apiRes) => {
            let body = '';
            apiRes.on('data', c => body += c);
            apiRes.on('end', () => {
                try {
                    if (apiRes.statusCode < 200 || apiRes.statusCode >= 300) return resolve(null);
                    const parsed = JSON.parse(body || 'null');
                    resolve(parsed);
                } catch (e) { resolve(null); }
            });
        });
        req.on('error', () => resolve(null));
        req.end();
    });
}

function normalizeForFrontend(type, raw) {
    if (!raw) return [];

    // If raw is an object containing a 'data' or 'cities' array, try to extract it
    let list = raw;
    if (raw.data && Array.isArray(raw.data)) list = raw.data;
    if (raw.cities && Array.isArray(raw.cities)) list = raw.cities;

    if (!Array.isArray(list)) return [];

    return list.map(item => {
        // Common fallbacks for fields
        const city = item.city || item.name || item.stationName || item.hotelName || item.town || item.title || '';
        const code = item.code || item.iata || item.stationCode || item.id || item.hotelCode || item.placeId || '';
        const location = item.location || item.airport || item.address || item.city || item.region || '';

        // For trains, use station name and code
        if (type === 'trains') {
            return { city: city || item.stationName || item.name || '', code: code || item.stationCode || item.code || '', location: location };
        }

        if (type === 'hotels') {
            return { city: city || item.city || item.name || '', code: code || item.id || '', location: location || item.address || '' };
        }

        // flights & buses and default
        return { city: city || item.city || item.name || '', code: code || item.iata || item.code || '', location: location };
    }).filter(i => i.code || i.city);
}

async function fetchAllAndSave() {
    const types = ['flights', 'trains', 'buses', 'hotels'];
    const out = {};
    for (const t of types) {
        try {
            const raw = await fetchCitiesFromAPI(t);
            const normalized = normalizeForFrontend(t, raw);
            out[t] = normalized.length ? normalized : [];
        } catch (e) {
            out[t] = [];
        }
    }
    // If API didn't return useful data for flights, seed from frontend assets if available
    try {
        const frontendSeedPath = path.join(__dirname, '../../../frontend/assets/data/cities.json');
        const seedRaw = await fs.readFile(frontendSeedPath, 'utf8').catch(() => null);
        if (seedRaw) {
            const seed = JSON.parse(seedRaw);
            if ((!out.flights || out.flights.length === 0) && Array.isArray(seed) && seed.length) {
                out.flights = seed.map(item => ({ city: item.city || item.code, code: item.code || item.iata || '', location: item.airport || item.location || item.country || '' }));
            }

            // If trains/buses/hotels empty, generate simple lists from seed cities
    const simpleCities = (seed || []).map(s => ({ city: s.city, code: s.code || s.iata || s.city })).filter(Boolean);
            if ((!out.trains || out.trains.length === 0) && simpleCities.length) {
        out.trains = simpleCities.map((c, i) => ({ city: c.city, code: (c.code || 'ST') + (i + 1), location: c.city + ' Railway Station' }));
            }
            if ((!out.buses || out.buses.length === 0) && simpleCities.length) {
        out.buses = simpleCities.map(c => ({ city: c.city, code: c.code + '-BUS', location: c.city + ' Bus Stand' }));
            }
            if ((!out.hotels || out.hotels.length === 0) && simpleCities.length) {
                out.hotels = simpleCities.map((c, i) => ({ city: c.city, code: `HT-${i+1}`, location: c.city }));
            }
        }
    } catch (e) {
        // ignore
    }

    await writeSavedCities(out);
    return out;
}

const indianRailwayStations = [
    { city: 'Delhi', code: 'NDLS', location: 'New Delhi Railway Station' },
    { city: 'Mumbai', code: 'CSMT', location: 'Chhatrapati Shivaji Maharaj Terminus' },
    { city: 'Mumbai', code: 'BCT', location: 'Mumbai Central' },
    { city: 'Kolkata', code: 'HWH', location: 'Howrah Junction' },
    { city: 'Kolkata', code: 'SDAH', location: 'Sealdah' },
    { city: 'Chennai', code: 'MAS', location: 'Chennai Central' },
    { city: 'Chennai', code: 'MS', location: 'Chennai Egmore' },
    { city: 'Bengaluru', code: 'SBC', location: 'KSR Bengaluru City Junction' },
    { city: 'Bengaluru', code: 'YPR', location: 'Yesvantpur Junction' },
    { city: 'Hyderabad', code: 'SC', location: 'Secunderabad Junction' },
    { city: 'Hyderabad', code: 'HYB', location: 'Hyderabad Deccan' },
    { city: 'Pune', code: 'PUNE', location: 'Pune Junction' },
    { city: 'Ahmedabad', code: 'ADI', location: 'Ahmedabad Junction' },
    { city: 'Jaipur', code: 'JP', location: 'Jaipur Junction' },
    { city: 'Lucknow', code: 'LKO', location: 'Lucknow Charbagh NR' },
    { city: 'Kanpur', code: 'CNB', location: 'Kanpur Central' },
    { city: 'Nagpur', code: 'NGP', location: 'Nagpur Junction' },
    { city: 'Indore', code: 'INDB', location: 'Indore Junction' },
    { city: 'Bhopal', code: 'BPL', location: 'Bhopal Junction' },
    { city: 'Patna', code: 'PNBE', location: 'Patna Junction' },
    { city: 'Agra', code: 'AGC', location: 'Agra Cantt' },
    { city: 'Varanasi', code: 'BSB', location: 'Varanasi Junction' },
    { city: 'Amritsar', code: 'ASR', location: 'Amritsar Junction' },
    { city: 'Chandigarh', code: 'CDG', location: 'Chandigarh Junction' },
    { city: 'Surat', code: 'ST', location: 'Surat' },
    { city: 'Vadodara', code: 'BRC', location: 'Vadodara Junction' },
    { city: 'Rajkot', code: 'RJT', location: 'Rajkot Junction' },
    { city: 'Gwalior', code: 'GWL', location: 'Gwalior Junction' },
    { city: 'Jabalpur', code: 'JBP', location: 'Jabalpur Junction' },
    { city: 'Ujjain', code: 'UJN', location: 'Ujjain Junction' },
    { city: 'Bhubaneswar', code: 'BBS', location: 'Bhubaneswar' },
    { city: 'Cuttack', code: 'CTC', location: 'Cuttack Junction' },
    { city: 'Guwahati', code: 'GHY', location: 'Guwahati' },
    { city: 'Ranchi', code: 'RNC', location: 'Ranchi Junction' },
    { city: 'Jamshedpur', code: 'TATA', location: 'Tatanagar Junction' },
    { city: 'Dhanbad', code: 'DHN', location: 'Dhanbad Junction' },
    { city: 'Raipur', code: 'R', location: 'Raipur Junction' },
    { city: 'Bilaspur', code: 'BSP', location: 'Bilaspur Junction' },
    { city: 'Dehradun', code: 'DDN', location: 'Dehradun' },
    { city: 'Jammu', code: 'JAT', location: 'Jammu Tawi' },
    { city: 'Haridwar', code: 'HW', location: 'Haridwar Junction' },
    { city: 'Gorakhpur', code: 'GKP', location: 'Gorakhpur Junction' },
    { city: 'Prayagraj', code: 'PRYJ', location: 'Prayagraj Junction' },
    { city: 'Mathura', code: 'MTJ', location: 'Mathura Junction' },
    { city: 'Jhansi', code: 'VGLJ', location: 'VGL Jhansi Junction' },
    { city: 'Kota', code: 'KOTA', location: 'Kota Junction' },
    { city: 'Jodhpur', code: 'JU', location: 'Jodhpur Junction' },
    { city: 'Udaipur', code: 'UDZ', location: 'Udaipur City' },
    { city: 'Bikaner', code: 'BKN', location: 'Bikaner Junction' },
    { city: 'Ajmer', code: 'AII', location: 'Ajmer Junction' },
    { city: 'Mysuru', code: 'MYS', location: 'Mysuru Junction' },
    { city: 'Hubballi', code: 'UBL', location: 'Sree Siddharoodha Swamiji Hubballi Junction' },
    { city: 'Mangaluru', code: 'MAQ', location: 'Mangaluru Central' },
    { city: 'Thiruvananthapuram', code: 'TVC', location: 'Thiruvananthapuram Central' },
    { city: 'Kozhikode', code: 'CLT', location: 'Kozhikode Main' },
    { city: 'Coimbatore', code: 'CBE', location: 'Coimbatore Junction' },
    { city: 'Madurai', code: 'MDU', location: 'Madurai Junction' },
    { city: 'Tiruchirappalli', code: 'TPJ', location: 'Tiruchirappalli Junction' },
    { city: 'Vijayawada', code: 'BZA', location: 'Vijayawada Junction' },
    { city: 'Visakhapatnam', code: 'VSKP', location: 'Visakhapatnam Junction' },
    { city: 'Tirupati', code: 'TPTY', location: 'Tirupati Main' }
];

const indianAirports = [
    { city: 'Delhi', code: 'DEL', location: 'Indira Gandhi International Airport' },
    { city: 'Mumbai', code: 'BOM', location: 'Chhatrapati Shivaji Maharaj International Airport' },
    { city: 'Bengaluru', code: 'BLR', location: 'Kempegowda International Airport' },
    { city: 'Hyderabad', code: 'HYD', location: 'Rajiv Gandhi International Airport' },
    { city: 'Chennai', code: 'MAA', location: 'Chennai International Airport' },
    { city: 'Kolkata', code: 'CCU', location: 'Netaji Subhas Chandra Bose International Airport' },
    { city: 'Ahmedabad', code: 'AMD', location: 'Sardar Vallabhbhai Patel International Airport' },
    { city: 'Pune', code: 'PNQ', location: 'Pune Airport' },
    { city: 'Goa', code: 'GOI', location: 'Dabolim Airport' },
    { city: 'Goa', code: 'GOX', location: 'Manohar International Airport' },
    { city: 'Kochi', code: 'COK', location: 'Cochin International Airport' },
    { city: 'Thiruvananthapuram', code: 'TRV', location: 'Trivandrum International Airport' },
    { city: 'Kozhikode', code: 'CCJ', location: 'Calicut International Airport' },
    { city: 'Jaipur', code: 'JAI', location: 'Jaipur International Airport' },
    { city: 'Lucknow', code: 'LKO', location: 'Chaudhary Charan Singh International Airport' },
    { city: 'Guwahati', code: 'GAU', location: 'Lokpriya Gopinath Bordoloi International Airport' },
    { city: 'Bhubaneswar', code: 'BBI', location: 'Biju Patnaik International Airport' },
    { city: 'Patna', code: 'PAT', location: 'Jay Prakash Narayan International Airport' },
    { city: 'Indore', code: 'IDR', location: 'Devi Ahilya Bai Holkar Airport' },
    { city: 'Nagpur', code: 'NAG', location: 'Dr. Babasaheb Ambedkar International Airport' },
    { city: 'Varanasi', code: 'VNS', location: 'Lal Bahadur Shastri International Airport' },
    { city: 'Amritsar', code: 'ATQ', location: 'Sri Guru Ram Dass Jee International Airport' },
    { city: 'Chandigarh', code: 'IXC', location: 'Chandigarh International Airport' },
    { city: 'Srinagar', code: 'SXR', location: 'Sheikh ul-Alam International Airport' },
    { city: 'Dehradun', code: 'DED', location: 'Jolly Grant Airport' },
    { city: 'Raipur', code: 'RPR', location: 'Swami Vivekananda Airport' },
    { city: 'Ranchi', code: 'IXR', location: 'Birsa Munda Airport' },
    { city: 'Mangaluru', code: 'IXE', location: 'Mangaluru International Airport' },
    { city: 'Coimbatore', code: 'CJB', location: 'Coimbatore International Airport' },
    { city: 'Tiruchirappalli', code: 'TRZ', location: 'Tiruchirappalli International Airport' },
    { city: 'Madurai', code: 'IXM', location: 'Madurai Airport' },
    { city: 'Visakhapatnam', code: 'VTZ', location: 'Visakhapatnam International Airport' },
    { city: 'Vijayawada', code: 'VGA', location: 'Vijayawada International Airport' },
    { city: 'Tirupati', code: 'TIR', location: 'Tirupati Airport' },
    { city: 'Port Blair', code: 'IXZ', location: 'Veer Savarkar International Airport' },
    { city: 'Surat', code: 'STV', location: 'Surat International Airport' },
    { city: 'Vadodara', code: 'BDQ', location: 'Vadodara Airport' },
    { city: 'Jodhpur', code: 'JDH', location: 'Jodhpur Airport' },
    { city: 'Udaipur', code: 'UDR', location: 'Maharana Pratap Airport' },
    { city: 'Bagdogra', code: 'IXB', location: 'Bagdogra International Airport' },
    { city: 'Dibrugarh', code: 'DIB', location: 'Dibrugarh Airport' },
    { city: 'Agartala', code: 'IXA', location: 'Maharaja Bir Bikram Airport' },
    { city: 'Imphal', code: 'IMF', location: 'Bir Tikendrajit International Airport' },
    { city: 'Jammu', code: 'IXJ', location: 'Jammu Airport' },
    { city: 'Bhopal', code: 'BHO', location: 'Raja Bhoj Airport' },
    { city: 'Leh', code: 'IXL', location: 'Kushok Bakula Rimpochee Airport' },
    { city: 'Gorakhpur', code: 'GOP', location: 'Mahayogi Gorakhnath Airport' },
    { city: 'Kanpur', code: 'KNU', location: 'Kanpur Airport' },
    { city: 'Gwalior', code: 'GWL', location: 'Gwalior Airport' },
    { city: 'Prayagraj', code: 'IXD', location: 'Prayagraj Airport' },
    { city: 'Hubballi', code: 'HBX', location: 'Hubballi Airport' },
    { city: 'Belagavi', code: 'IXG', location: 'Belagavi Airport' }
];

const indianBusStands = [
    { city: 'Delhi', code: 'DEL-ISBT', location: 'Kashmere Gate ISBT' },
    { city: 'Delhi', code: 'DEL-ANVT', location: 'Anand Vihar ISBT' },
    { city: 'Mumbai', code: 'MUM-BCT', location: 'Mumbai Central Bus Depot' },
    { city: 'Mumbai', code: 'MUM-BRL', location: 'Borivali Nancy Colony' },
    { city: 'Pune', code: 'PUN-SWG', location: 'Swargate Bus Stand' },
    { city: 'Pune', code: 'PUN-SHV', location: 'Shivajinagar Bus Stand' },
    { city: 'Bengaluru', code: 'BLR-MJS', location: 'Majestic Bus Station (Kempegowda)' },
    { city: 'Bengaluru', code: 'BLR-MDI', location: 'Madiwala Bus Stand' },
    { city: 'Hyderabad', code: 'HYD-MGB', location: 'Mahatma Gandhi Bus Station' },
    { city: 'Hyderabad', code: 'HYD-JBS', location: 'Jubilee Bus Station' },
    { city: 'Chennai', code: 'CHN-CMB', location: 'Chennai Mofussil Bus Terminus (CMBT)' },
    { city: 'Kolkata', code: 'CCU-ESB', location: 'Esplanade Bus Terminus' },
    { city: 'Ahmedabad', code: 'AMD-GIT', location: 'Gita Mandir Bus Terminal' },
    { city: 'Surat', code: 'SRT-CEN', location: 'Surat Central Bus Station' },
    { city: 'Jaipur', code: 'JAI-SND', location: 'Sindhi Camp Bus Stand' },
    { city: 'Lucknow', code: 'LKO-ALM', location: 'Alambagh Bus Stand' },
    { city: 'Lucknow', code: 'LKO-KSR', location: 'Kaiserbagh Bus Stand' },
    { city: 'Kanpur', code: 'KNP-JHK', location: 'Jhakarkati Bus Stand' },
    { city: 'Nagpur', code: 'NGP-GAN', location: 'Ganeshpeth Bus Stand' },
    { city: 'Indore', code: 'IND-SRT', location: 'Sarwate Bus Stand' },
    { city: 'Bhopal', code: 'BPL-NAD', location: 'Nadra Bus Stand' },
    { city: 'Bhopal', code: 'BPL-ISBT', location: 'ISBT Bhopal' },
    { city: 'Patna', code: 'PAT-BKP', location: 'Bankipur Bus Stand' },
    { city: 'Patna', code: 'PAT-ISBT', location: 'Patliputra ISBT' },
    { city: 'Agra', code: 'AGR-ISBT', location: 'ISBT Agra' },
    { city: 'Varanasi', code: 'BSB-CTY', location: 'Varanasi Cantt Bus Station' },
    { city: 'Amritsar', code: 'ASR-ISBT', location: 'Amritsar ISBT' },
    { city: 'Chandigarh', code: 'CDG-43', location: 'Sector 43 ISBT' },
    { city: 'Chandigarh', code: 'CDG-17', location: 'Sector 17 ISBT' },
    { city: 'Guwahati', code: 'GAU-ISBT', location: 'ISBT Guwahati' },
    { city: 'Bhubaneswar', code: 'BBS-BRM', location: 'Baramunda Bus Stand' },
    { city: 'Ranchi', code: 'RNC-KHD', location: 'Khadgarha Bus Stand' },
    { city: 'Dehradun', code: 'DDN-ISBT', location: 'ISBT Dehradun' },
    { city: 'Haridwar', code: 'HRW-BS', location: 'Haridwar Bus Stand' },
    { city: 'Goa', code: 'GOA-PNJ', location: 'Panaji KTC Bus Stand' },
    { city: 'Goa', code: 'GOA-MGA', location: 'Margao KTC Bus Stand' },
    { city: 'Vadodara', code: 'BDQ-CEN', location: 'Vadodara Central Bus Station' },
    { city: 'Rajkot', code: 'RJT-CEN', location: 'Rajkot Central Bus Station' },
    { city: 'Gwalior', code: 'GWL-ISBT', location: 'ISBT Gwalior' },
    { city: 'Jabalpur', code: 'JBP-ISBT', location: 'ISBT Jabalpur' },
    { city: 'Ujjain', code: 'UJN-NAN', location: 'Nanakheda Bus Stand' },
    { city: 'Cuttack', code: 'CTC-BDB', location: 'Badambadi Bus Stand' },
    { city: 'Raipur', code: 'RPR-PND', location: 'Pandri Bus Stand' },
    { city: 'Bilaspur', code: 'BSP-HBT', location: 'Hi-Tech Bus Stand' },
    { city: 'Gorakhpur', code: 'GKP-BS', location: 'Gorakhpur Bus Station' },
    { city: 'Prayagraj', code: 'PRY-CIV', location: 'Civil Lines Bus Stand' },
    { city: 'Jodhpur', code: 'JDH-RKB', location: 'Rai Ka Bagh Bus Stand' },
    { city: 'Udaipur', code: 'UDR-UDI', location: 'Udiapole Bus Stand' },
    { city: 'Ajmer', code: 'AJM-BS', location: 'Ajmer Bus Stand' },
    { city: 'Mysuru', code: 'MYS-SUB', location: 'Suburban Bus Stand' },
    { city: 'Mangaluru', code: 'IXE-KSR', location: 'KSRTC Bus Stand' },
    { city: 'Thiruvananthapuram', code: 'TRV-KSR', location: 'Thampanoor KSRTC Bus Stand' },
    { city: 'Kozhikode', code: 'CCJ-KSR', location: 'Kozhikode KSRTC Bus Stand' },
    { city: 'Coimbatore', code: 'CJB-GAN', location: 'Gandhipuram Central Bus Stand' },
    { city: 'Madurai', code: 'IXM-MAT', location: 'Mattuthavani Bus Stand' },
    { city: 'Tiruchirappalli', code: 'TRZ-CEN', location: 'Central Bus Stand' },
    { city: 'Vijayawada', code: 'VGA-PNB', location: 'Pandit Nehru Bus Station' },
    { city: 'Visakhapatnam', code: 'VTZ-DWC', location: 'Dwaraka Bus Station' },
    { city: 'Tirupati', code: 'TIR-CEN', location: 'Tirupati Central Bus Station' }
];

const indianHotelCities = [
    { city: 'Delhi', code: 'HT-DEL', location: 'New Delhi & NCR' },
    { city: 'Mumbai', code: 'HT-BOM', location: 'Mumbai, Maharashtra' },
    { city: 'Bengaluru', code: 'HT-BLR', location: 'Bengaluru, Karnataka' },
    { city: 'Hyderabad', code: 'HT-HYD', location: 'Hyderabad, Telangana' },
    { city: 'Chennai', code: 'HT-MAA', location: 'Chennai, Tamil Nadu' },
    { city: 'Kolkata', code: 'HT-CCU', location: 'Kolkata, West Bengal' },
    { city: 'Pune', code: 'HT-PNQ', location: 'Pune, Maharashtra' },
    { city: 'Ahmedabad', code: 'HT-AMD', location: 'Ahmedabad, Gujarat' },
    { city: 'Goa', code: 'HT-GOI', location: 'Goa' },
    { city: 'Jaipur', code: 'HT-JAI', location: 'Jaipur, Rajasthan' },
    { city: 'Agra', code: 'HT-AGR', location: 'Agra, Uttar Pradesh' },
    { city: 'Udaipur', code: 'HT-UDR', location: 'Udaipur, Rajasthan' },
    { city: 'Jodhpur', code: 'HT-JDH', location: 'Jodhpur, Rajasthan' },
    { city: 'Jaisalmer', code: 'HT-JSA', location: 'Jaisalmer, Rajasthan' },
    { city: 'Kochi', code: 'HT-COK', location: 'Kochi, Kerala' },
    { city: 'Thiruvananthapuram', code: 'HT-TRV', location: 'Trivandrum, Kerala' },
    { city: 'Munnar', code: 'HT-MUN', location: 'Munnar, Kerala' },
    { city: 'Alappuzha', code: 'HT-ALP', location: 'Alleppey, Kerala' },
    { city: 'Chandigarh', code: 'HT-IXC', location: 'Chandigarh' },
    { city: 'Amritsar', code: 'HT-ATQ', location: 'Amritsar, Punjab' },
    { city: 'Shimla', code: 'HT-SML', location: 'Shimla, Himachal Pradesh' },
    { city: 'Manali', code: 'HT-MAN', location: 'Manali, Himachal Pradesh' },
    { city: 'Dehradun', code: 'HT-DED', location: 'Dehradun, Uttarakhand' },
    { city: 'Mussoorie', code: 'HT-MUS', location: 'Mussoorie, Uttarakhand' },
    { city: 'Nainital', code: 'HT-NTL', location: 'Nainital, Uttarakhand' },
    { city: 'Haridwar', code: 'HT-HDW', location: 'Haridwar, Uttarakhand' },
    { city: 'Rishikesh', code: 'HT-RIS', location: 'Rishikesh, Uttarakhand' },
    { city: 'Varanasi', code: 'HT-VNS', location: 'Varanasi, Uttar Pradesh' },
    { city: 'Lucknow', code: 'HT-LKO', location: 'Lucknow, Uttar Pradesh' },
    { city: 'Kanpur', code: 'HT-KNU', location: 'Kanpur, Uttar Pradesh' },
    { city: 'Patna', code: 'HT-PAT', location: 'Patna, Bihar' },
    { city: 'Bodh Gaya', code: 'HT-BGY', location: 'Bodh Gaya, Bihar' },
    { city: 'Guwahati', code: 'HT-GAU', location: 'Guwahati, Assam' },
    { city: 'Shillong', code: 'HT-SHL', location: 'Shillong, Meghalaya' },
    { city: 'Gangtok', code: 'HT-GTO', location: 'Gangtok, Sikkim' },
    { city: 'Darjeeling', code: 'HT-DAJ', location: 'Darjeeling, West Bengal' },
    { city: 'Bhubaneswar', code: 'HT-BBI', location: 'Bhubaneswar, Odisha' },
    { city: 'Puri', code: 'HT-PUR', location: 'Puri, Odisha' },
    { city: 'Tirupati', code: 'HT-TIR', location: 'Tirupati, Andhra Pradesh' },
    { city: 'Visakhapatnam', code: 'HT-VTZ', location: 'Visakhapatnam, Andhra Pradesh' },
    { city: 'Mysuru', code: 'HT-MYS', location: 'Mysore, Karnataka' },
    { city: 'Ooty', code: 'HT-OOT', location: 'Ooty, Tamil Nadu' },
    { city: 'Coorg', code: 'HT-CRG', location: 'Madikeri, Karnataka' },
    { city: 'Kodaikanal', code: 'HT-KOD', location: 'Kodaikanal, Tamil Nadu' },
    { city: 'Madurai', code: 'HT-IXM', location: 'Madurai, Tamil Nadu' },
    { city: 'Coimbatore', code: 'HT-CJB', location: 'Coimbatore, Tamil Nadu' },
    { city: 'Mangaluru', code: 'HT-IXE', location: 'Mangalore, Karnataka' },
    { city: 'Pondicherry', code: 'HT-PNY', location: 'Puducherry' },
    { city: 'Port Blair', code: 'HT-IXZ', location: 'Andaman & Nicobar Islands' },
    { city: 'Srinagar', code: 'HT-SXR', location: 'Srinagar, Jammu & Kashmir' },
    { city: 'Leh', code: 'HT-IXL', location: 'Leh, Ladakh' },
    { city: 'Surat', code: 'HT-STV', location: 'Surat, Gujarat' },
    { city: 'Vadodara', code: 'HT-BDQ', location: 'Vadodara, Gujarat' }
];

const indianPackageDestinations = [
    { city: 'Goa', code: 'PK-GOA', location: 'Goa, India' },
    { city: 'Kerala', code: 'PK-KER', location: 'Kerala, India' },
    { city: 'Manali', code: 'PK-MAN', location: 'Himachal Pradesh, India' },
    { city: 'Jaipur', code: 'PK-JAI', location: 'Rajasthan, India' },
    { city: 'Kashmir', code: 'PK-KAS', location: 'Jammu & Kashmir, India' },
    { city: 'Andaman', code: 'PK-AND', location: 'Andaman & Nicobar Islands' },
    { city: 'Ladakh', code: 'PK-LAD', location: 'Ladakh, India' },
    { city: 'Sikkim', code: 'PK-SIK', location: 'Sikkim, India' },
    { city: 'Darjeeling', code: 'PK-DAR', location: 'West Bengal, India' },
    { city: 'Ooty', code: 'PK-OOT', location: 'Tamil Nadu, India' },
    { city: 'Coorg', code: 'PK-CRG', location: 'Karnataka, India' },
    { city: 'Udaipur', code: 'PK-UDR', location: 'Rajasthan, India' },
    { city: 'Agra', code: 'PK-AGR', location: 'Uttar Pradesh, India' },
    { city: 'Shimla', code: 'PK-SML', location: 'Himachal Pradesh, India' },
    { city: 'Nainital', code: 'PK-NTL', location: 'Uttarakhand, India' },
    { city: 'Dubai', code: 'PK-DXB', location: 'United Arab Emirates' },
    { city: 'Maldives', code: 'PK-MLE', location: 'Republic of Maldives' },
    { city: 'Bali', code: 'PK-DPS', location: 'Indonesia' },
    { city: 'Thailand', code: 'PK-BKK', location: 'Thailand' },
    { city: 'Singapore', code: 'PK-SIN', location: 'Singapore' }
];

exports.cities = async (req, res) => {
    try {
        const type = req.query.type;
        const getAll = req.query.all === 'true' || !type;

        if (type === 'hotels') {
            return res.json(indianHotelCities);
        }

        if (type === 'packages') {
            return res.json(indianPackageDestinations);
        }

        if (type === 'trains') {
            return res.json(indianRailwayStations);
        }

        if (type === 'flights') {
            return res.json(indianAirports);
        }
        
        if (type === 'buses') {
            return res.json(indianBusStands);
        }

        const cacheKey = getAll ? 'cities:all' : `cities:${type}`;
        const cached = apiCache.get(cacheKey);
        if (cached) {
            if (getAll) {
                cached.trains = indianRailwayStations;
                cached.flights = indianAirports;
                cached.buses = indianBusStands;
                cached.hotels = indianHotelCities;
                cached.packages = indianPackageDestinations;
            }
            return res.json(cached);
        }

        const saved = await readSavedCities();
        if (saved) {
            if (getAll) {
                saved.trains = indianRailwayStations;
                saved.flights = indianAirports;
                saved.buses = indianBusStands;
                saved.hotels = indianHotelCities;
                saved.packages = indianPackageDestinations;
                apiCache.set(cacheKey, saved);
                return res.json(saved);
            } else if (Array.isArray(saved[type]) && saved[type].length) {
                apiCache.set(cacheKey, saved[type]);
                return res.json(saved[type]);
            }
        }

        // If file doesn't exist or is empty, fetch all once and save
        const fetchedAll = await fetchAllAndSave();
        fetchedAll.trains = indianRailwayStations;
        fetchedAll.flights = indianAirports;
        fetchedAll.buses = indianBusStands;
        fetchedAll.hotels = indianHotelCities;
        fetchedAll.packages = indianPackageDestinations;

        if (getAll) {
            apiCache.set(cacheKey, fetchedAll);
            return res.json(fetchedAll);
        } else {
            const result = fetchedAll[type] && fetchedAll[type].length ? fetchedAll[type] : (
                type === 'buses' ? indianBusStands :
                type === 'hotels' ? indianHotelCities :
                type === 'packages' ? indianPackageDestinations :
                indianAirports
            );
            apiCache.set(cacheKey, result);
            return res.json(result);
        }
    } catch (error) {
        logger.error('Cities route error:', error.message);
        return res.status(500).json(req.query.type ? [] : {});
    }
};

exports.seats = async (req, res) => {
    const { type, name } = req.query;

    if (!type || !name) {
        return res.json({ bookedSeats: [], pendingSeats: [] });
    }

    // Safely extract user ID from token if passed
    let userId = req.user?.id;
    if (!userId && req.headers.authorization) {
        try {
            // This is not ideal, but keeping it for now.
            const jwt = require('jsonwebtoken');
            const token = req.headers.authorization.split(' ')[1];
            const decoded = jwt.verify(token, process.env.JWT_SECRET || process.env.JWT_KEY || 'fallback_secret');
            userId = decoded.id;
        } catch (e) {}
    }

    let rows = [];
    try {
        const pool = getPool();
        [rows] = await pool.query(
            `SELECT user_id, details, status, created_at
             FROM bookings
             WHERE booking_type = ? AND status IN ('pending', 'confirmed')`,
            [type]
        );
    } catch (error) {
        return res.json({ bookedSeats: [], pendingSeats: [] });
    }

    const bookedSeats = new Set();
    const now = new Date();

    rows.forEach(row => {
        const details = parseDetails(row.details);
        if (details.name !== name) return;

        if (row.status === 'pending') {
            const draftAge = now - new Date(row.created_at);
            if (draftAge > 60 * 60 * 1000) return; // Expired after 1 hour, free the seat
            if (userId && row.user_id === userId) return; // Don't block the seat for the owner who drafted it
        }

        if (Array.isArray(details.passengers)) {
            details.passengers.forEach(passenger => {
                if (passenger.seat) bookedSeats.add(passenger.seat);
            });
        }

        if (details.seat) {
            String(details.seat)
                .split(',')
                .map(seat => seat.trim())
                .filter(Boolean)
                .forEach(seat => bookedSeats.add(seat));
        }
    });

    res.json({ bookedSeats: Array.from(bookedSeats), pendingSeats: [] });
};

exports.aiRecommendations = async (req, res) => {
    const fallback = {
        recommendations: [
            'Book weekday flights for better pricing.',
            'Add hotel and cab together to unlock package discounts.',
            'Goa and Kerala are trending for your saved beach searches.'
        ]
    };

    if (!process.env.GROQ_API_KEY) {
        return res.json(fallback);
    }

    try {
        const prompt = `You are an expert travel recommendations assistant for JaldiTrip. Provide 3 concise and professional suggestions for travelers booking trips in India. Keep the tone business-friendly and include smart package planning, budget tips, and local experience highlights.`;
        const response = await sendGroqPrompt(prompt);
        const recommendations = response
            .split(/\r?\n/)
            .map(line => line.trim())
            .filter(line => line)
            .map(line => line.replace(/^[-•\d\.\s]+/, '').trim())
            .slice(0, 5);

        return res.json({ recommendations: recommendations.length ? recommendations : fallback.recommendations });
    } catch (error) {
        logger.warn('Groq AI recommendations error:', error.message);
        return res.json(fallback);
    }
};

exports.aiChat = async (req, res) => {
    const { message, context } = req.body || {};
    if (!message || !String(message).trim()) {
        return res.status(400).json({ message: 'Message is required for the AI assistant.' });
    }

    const fallbackReply = 'I am here to help with your travel plan. Try asking for package highlights, itinerary tips, or a quick booking recommendation.';
    if (!process.env.GROQ_API_KEY) {
        return res.json({ reply: fallbackReply, source: 'fallback' });
    }

    try {
        const prompt = buildAiPrompt(String(message).trim(), context);
        const reply = await sendGroqPrompt(prompt);
        return res.json({ reply: reply || fallbackReply, source: 'groq' });
    } catch (error) {
        logger.warn('Groq AI chat error:', error.message);
        return res.status(502).json({ message: 'AI service is currently unavailable. Please try again later.' });
    }
};
