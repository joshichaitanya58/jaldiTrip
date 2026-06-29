const { getPool } = require('../config/db');
const UserModel = require('../models/user.model');
const BookingModel = require('../models/booking.model');
const HttpError = require('../utils/httpError');

const MODULES = [
    { slug: 'users', label: 'User Management', icon: 'bi-people-fill', tone: 'success' },
    { slug: 'roles', label: 'Role Management', icon: 'bi-person-gear', tone: 'primary' },
    { slug: 'bookings', label: 'Booking Management', icon: 'bi-ticket-perforated-fill', tone: 'info' },
    { slug: 'track-pnr', label: 'Track PNR', icon: 'bi-search', tone: 'warning' },
    { slug: 'coupons', label: 'Coupon Management', icon: 'bi-ticket-detailed', tone: 'warning' },
    { slug: 'offers', label: 'Offers Management', icon: 'bi-tags-fill', tone: 'warning' },
    { slug: 'packages', label: 'Package Management', icon: 'bi-suitcase2-fill', tone: 'primary' },
    { slug: 'hotels', label: 'Hotel Management', icon: 'bi-building-fill', tone: 'info' },
    { slug: 'flights', label: 'Flight Management', icon: 'bi-airplane-fill', tone: 'primary' },
    { slug: 'trains', label: 'Train Management', icon: 'bi-train-front-fill', tone: 'success' },
    { slug: 'buses', label: 'Bus Management', icon: 'bi-bus-front-fill', tone: 'danger' },
    { slug: 'refunds', label: 'Refund Management', icon: 'bi-arrow-counterclockwise', tone: 'danger' },
    { slug: 'reports', label: 'Reports Generation', icon: 'bi-file-earmark-bar-graph-fill', tone: 'primary' },
    { slug: 'notifications', label: 'Notification Management', icon: 'bi-megaphone-fill', tone: 'warning' },
    { slug: 'support', label: 'Support Management', icon: 'bi-headset', tone: 'danger' },
    { slug: 'settings', label: 'System Settings', icon: 'bi-sliders2', tone: 'info' },
    { slug: 'content', label: 'Content Management', icon: 'bi-layout-text-window-reverse', tone: 'success' }
];

function parseDetails(details) {
    if (!details) return {};
    if (typeof details === 'object') return details;
    try {
        return JSON.parse(details);
    } catch (error) {
        return {};
    }
}

function numberValue(value) {
    return Number(value || 0);
}

async function safeRows(sql, params = []) {
    const pool = getPool();
    try {
        const [rows] = await pool.query(sql, params);
        return rows;
    } catch (error) {
        return [];
    }
}

async function safeOne(sql, params = []) {
    const rows = await safeRows(sql, params);
    return rows[0] || {};
}

async function safeScalar(sql, params = [], key = 'total') {
    const row = await safeOne(sql, params);
    return numberValue(row[key]);
}

async function writeAudit(req, action, metadata = {}) {
    const pool = getPool();
    try {
        await pool.query(
            'INSERT INTO admin_audit_logs (admin_id, action, metadata) VALUES (?, ?, ?)',
            [req.user.id, action, JSON.stringify(metadata)]
        );
    } catch (error) {
        // Audit logging should not block the admin operation.
    }
}

async function inventorySnapshot() {
    const [flights, trains, buses, hotels, packages] = await Promise.all([
        safeOne('SELECT COUNT(*) AS total, COALESCE(SUM(available_seats), 0) AS available FROM flights'),
        safeOne('SELECT COUNT(*) AS total, COALESCE(SUM(available_seats), 0) AS available FROM trains'),
        safeOne('SELECT COUNT(*) AS total FROM buses'),
        safeOne('SELECT COUNT(*) AS total, COALESCE(AVG(star_rating), 0) AS averageRating FROM hotels'),
        safeOne('SELECT COUNT(*) AS total, SUM(is_active = 1) AS active FROM packages')
    ]);

    const [flightRows, trainRows, busRows, hotelRows, packageRows] = await Promise.all([
        safeRows(`SELECT id, airline AS provider, flight_no AS name, source_code, destination_code,
                         departure_time, base_fare AS price, available_seats AS capacity
                  FROM flights ORDER BY departure_time DESC LIMIT 8`),
        safeRows(`SELECT id, train_no AS provider, train_name AS name, source_station, destination_station,
                         departure_time, base_fare AS price, available_seats AS capacity
                  FROM trains ORDER BY departure_time DESC LIMIT 8`),
        safeRows(`SELECT id, operator AS provider, bus_type AS name, source_city, destination_city,
                         departure_time, base_fare AS price
                  FROM buses ORDER BY departure_time DESC LIMIT 8`),
        safeRows(`SELECT id, 'JaldiTrip Hotels' AS provider, name, city, star_rating AS rating, base_price AS price
                  FROM hotels ORDER BY id DESC LIMIT 8`),
        safeRows(`SELECT id, 'Jaldi Holidays' AS provider, title AS name, destination, duration_days,
                         theme, price, is_active
                  FROM packages ORDER BY id DESC LIMIT 8`)
    ]);

    return {
        flights: {
            total: numberValue(flights.total),
            available: numberValue(flights.available),
            records: flightRows.map(row => ({
                id: row.id,
                provider: row.provider,
                name: row.name,
                route: `${row.source_code || ''} -> ${row.destination_code || ''}`,
                date: row.departure_time,
                price: numberValue(row.price),
                capacity: numberValue(row.capacity)
            }))
        },
        trains: {
            total: numberValue(trains.total),
            available: numberValue(trains.available),
            records: trainRows.map(row => ({
                id: row.id,
                provider: row.provider,
                name: row.name,
                route: `${row.source_station || ''} -> ${row.destination_station || ''}`,
                date: row.departure_time,
                price: numberValue(row.price),
                capacity: numberValue(row.capacity)
            }))
        },
        buses: {
            total: numberValue(buses.total),
            available: null,
            records: busRows.map(row => ({
                id: row.id,
                provider: row.provider,
                name: row.name,
                route: `${row.source_city || ''} -> ${row.destination_city || ''}`,
                date: row.departure_time,
                price: numberValue(row.price)
            }))
        },
        hotels: {
            total: numberValue(hotels.total),
            averageRating: numberValue(hotels.averageRating).toFixed(1),
            records: hotelRows.map(row => ({
                id: row.id,
                provider: row.provider,
                name: row.name,
                route: row.city,
                rating: numberValue(row.rating),
                price: numberValue(row.price)
            }))
        },
        packages: {
            total: numberValue(packages.total),
            active: numberValue(packages.active),
            records: packageRows.map(row => ({
                id: row.id,
                provider: row.provider,
                name: row.name,
                route: row.destination,
                duration: `${row.duration_days || 0}D`,
                theme: row.theme,
                price: numberValue(row.price),
                isActive: Boolean(row.is_active)
            }))
        }
    };
}

function buildModules({ totalUsers, totalBookings, roleRows, inventory, offers, refunds, notifications, supportTickets }) {
    const roleCounts = roleRows.reduce((map, row) => ({ ...map, [row.role || 'user']: numberValue(row.total) }), {});
    const counts = {
        users: totalUsers,
        roles: roleCounts.admin || 0,
        bookings: totalBookings,
        'track-pnr': totalBookings,
        coupons: offers.length,
        offers: offers.length,
        packages: inventory.packages.total,
        hotels: inventory.hotels.total,
        flights: inventory.flights.total,
        trains: inventory.trains.total,
        buses: inventory.buses.total,
        refunds: refunds.filter(refund => ['requested', 'processing'].includes(refund.status)).length,
        reports: totalBookings,
        notifications: notifications.length,
        support: supportTickets.filter(ticket => ['open', 'in_progress'].includes(ticket.status)).length,
        settings: 4,
        content: inventory.packages.total + inventory.hotels.total + offers.length
    };

    return MODULES.map(module => ({
        ...module,
        count: counts[module.slug] || 0,
        status: module.slug === 'refunds' && counts.refunds ? 'Needs review' : 'Live',
        note: module.slug === 'roles'
            ? `${roleCounts.admin || 0} admins`
            : module.slug === 'settings'
                ? 'DB, APIs, security'
                : `${counts[module.slug] || 0} records`
    }));
}

exports.analytics = async (req, res) => {
    const [totalUsers, totalBookings, revenue, bookingTypes, bookingStatuses] = await Promise.all([
        UserModel.count(),
        BookingModel.count(),
        BookingModel.revenueEstimate(),
        safeRows('SELECT booking_type, COUNT(*) AS total FROM bookings GROUP BY booking_type ORDER BY total DESC'),
        safeRows('SELECT status, COUNT(*) AS total FROM bookings GROUP BY status ORDER BY total DESC')
    ]);

    const revenueMix = bookingTypes.map(row => ({
        label: row.booking_type || 'booking',
        value: numberValue(row.total)
    }));

    res.json({
        totalUsers,
        totalBookings,
        revenue,
        revenueMix,
        bookingStatuses: bookingStatuses.map(row => ({ label: row.status || 'unknown', value: numberValue(row.total) })),
        modules: MODULES,
        generatedAt: new Date().toISOString()
    });
};

exports.operations = async (req, res) => {
    const [totalUsers, totalBookings, revenue, users, bookings, roleRows, typeRows, statusRows, inventory, offers, refunds, payments, supportTickets, notifications, reviews, auditLogs] = await Promise.all([
        UserModel.count(),
        BookingModel.count(),
        BookingModel.revenueEstimate(),
        UserModel.list({ limit: 8 }),
        BookingModel.list({ limit: 10 }),
        safeRows('SELECT role, COUNT(*) AS total FROM users GROUP BY role'),
        safeRows('SELECT booking_type, COUNT(*) AS total FROM bookings GROUP BY booking_type ORDER BY total DESC'),
        safeRows('SELECT status, COUNT(*) AS total FROM bookings GROUP BY status ORDER BY total DESC'),
        inventorySnapshot(),
        safeRows('SELECT * FROM offers ORDER BY created_at DESC LIMIT 20'),
        safeRows(`SELECT refunds.*, bookings.booking_type, bookings.user_id, users.fullName, users.email
                  FROM refunds
                  LEFT JOIN bookings ON bookings.id = refunds.booking_id
                  LEFT JOIN users ON users.id = bookings.user_id
                  ORDER BY refunds.created_at DESC LIMIT 20`),
        safeRows(`SELECT payments.*, users.fullName, users.email, bookings.booking_type
                  FROM payments
                  LEFT JOIN users ON users.id = payments.user_id
                  LEFT JOIN bookings ON bookings.id = payments.booking_id
                  ORDER BY payments.created_at DESC LIMIT 20`),
        safeRows(`SELECT support_tickets.*, users.fullName, users.email
                  FROM support_tickets
                  LEFT JOIN users ON users.id = support_tickets.user_id
                  ORDER BY support_tickets.created_at DESC LIMIT 20`),
        safeRows(`SELECT id, title, message, type, user_id, is_read, created_at
                  FROM notifications
                  ORDER BY created_at DESC LIMIT 30`),
        safeRows(`SELECT reviews.*, users.fullName, users.email
                  FROM reviews
                  LEFT JOIN users ON users.id = reviews.user_id
                  ORDER BY reviews.created_at DESC LIMIT 20`),
        safeRows(`SELECT admin_audit_logs.*, users.fullName
                  FROM admin_audit_logs
                  LEFT JOIN users ON users.id = admin_audit_logs.admin_id
                  ORDER BY admin_audit_logs.created_at DESC LIMIT 20`)
    ]);

    const openRefunds = refunds.filter(refund => ['requested', 'processing'].includes(refund.status)).length;
    const openTickets = supportTickets.filter(ticket => ['open', 'in_progress'].includes(ticket.status)).length;
    const modules = buildModules({ totalUsers, totalBookings, roleRows, inventory, offers, refunds, notifications, supportTickets });

    res.json({
        metrics: {
            totalUsers,
            totalBookings,
            revenue,
            openRefunds,
            openTickets,
            activeOffers: offers.filter(offer => Number(offer.is_active) === 1).length
        },
        modules,
        users,
        bookings,
        bookingTypes: typeRows.map(row => ({ label: row.booking_type || 'booking', value: numberValue(row.total) })),
        bookingStatuses: statusRows.map(row => ({ label: row.status || 'unknown', value: numberValue(row.total) })),
        roles: roleRows.map(row => ({ label: row.role || 'user', value: numberValue(row.total) })),
        inventory,
        offers: offers.map(offer => ({
            ...offer,
            discount_value: numberValue(offer.discount_value),
            is_active: Number(offer.is_active)
        })),
        refunds: refunds.map(refund => ({ ...refund, amount: numberValue(refund.amount) })),
        payments: payments.map(payment => ({ ...payment, amount: numberValue(payment.amount) })),
        supportTickets,
        notifications,
        reviews,
        auditLogs: auditLogs.map(log => ({ ...log, metadata: parseDetails(log.metadata) })),
        system: {
            database: 'online',
            nodeEnv: process.env.NODE_ENV || 'development',
            serverTime: new Date().toISOString(),
            rateLimit: Number(process.env.RATE_LIMIT_MAX || 300),
            pollSeconds: 600
        },
        generatedAt: new Date().toISOString()
    });
};

exports.users = async (req, res) => {
    const pool = getPool();
    const { q = '', role = '', limit = 50, offset = 0 } = req.query;
    const params = [];
    const where = [];

    if (q) {
        where.push('(users.fullName LIKE ? OR users.email LIKE ? OR users.phone LIKE ?)');
        params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }

    if (role) {
        where.push('users.role = ?');
        params.push(role);
    }

    const maxLimit = Math.min(Number(limit) || 50, 100);
    params.push(maxLimit, Number(offset) || 0);

    const [rows] = await pool.query(
        `SELECT users.id, users.fullName, users.email, users.phone, users.role, users.membership,
                users.created_at, COUNT(bookings.id) AS totalBookings
         FROM users
         LEFT JOIN bookings ON bookings.user_id = users.id
         ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
         GROUP BY users.id
         ORDER BY users.created_at DESC
         LIMIT ? OFFSET ?`,
        params
    );

    res.json({
        users: rows.map(row => ({
            id: row.id,
            fullName: row.fullName || 'Traveler',
            email: row.email,
            phone: row.phone,
            role: row.role || 'user',
            membership: row.membership || 'normal',
            createdAt: row.created_at,
            totalBookings: numberValue(row.totalBookings)
        }))
    });
};

exports.bookings = async (req, res) => {
    const pool = getPool();
    const { q = '', status = '', type = '', limit = 50, offset = 0 } = req.query;
    const params = [];
    const where = [];

    if (q) {
        where.push('(users.fullName LIKE ? OR users.email LIKE ? OR bookings.booking_type LIKE ? OR bookings.pnr LIKE ?)');
        params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
    }

    if (status) {
        where.push('bookings.status = ?');
        params.push(status);
    }

    if (type) {
        where.push('bookings.booking_type = ?');
        params.push(type);
    }

    params.push(Math.min(Number(limit) || 50, 100), Number(offset) || 0);

    const [rows] = await pool.query(
        `SELECT bookings.*, users.fullName, users.email
         FROM bookings
         LEFT JOIN users ON users.id = bookings.user_id
         ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
         ORDER BY bookings.created_at DESC
         LIMIT ? OFFSET ?`,
        params
    );

    res.json({
        bookings: rows.map(row => ({
            id: row.id,
            userId: row.user_id,
            fullName: row.fullName,
            email: row.email,
            bookingType: row.booking_type,
            status: row.status || 'confirmed',
            details: parseDetails(row.details),
            createdAt: row.created_at
        }))
    });
};

exports.updateUserRole = async (req, res) => {
    const { id } = req.params;
    const { role } = req.body;

    if (!role) {
        throw new HttpError(400, 'Role is required.');
    }

    const validRoles = ['guest', 'user', 'premium', 'admin'];
    if (!validRoles.includes(role)) {
        throw new HttpError(400, 'Invalid role specified.');
    }

    const user = await UserModel.updateRole(Number(id), role);
    await writeAudit(req, 'user.role_updated', { userId: Number(id), role });
    res.json({ user, message: 'User role updated successfully.' });
};

exports.updateBookingStatus = async (req, res) => {
    const { id } = req.params;
    const { status } = req.body;

    if (!status) {
        throw new HttpError(400, 'Status is required.');
    }

    const booking = await BookingModel.updateStatus(Number(id), status);
    await writeAudit(req, 'booking.status_updated', { bookingId: Number(id), status });
    res.json({ booking, message: 'Booking status updated successfully.' });
};

exports.createOffer = async (req, res) => {
    const pool = getPool();
    const { title, code, discountType, discountValue, targetRole = 'all', startsAt = null, endsAt = null } = req.body;

    if (!title || !code || !discountType || !discountValue) {
        throw new HttpError(400, 'Title, code, discount type and value are required.');
    }

    if (!['percent', 'flat'].includes(discountType)) {
        throw new HttpError(400, 'Discount type must be percent or flat.');
    }

    try {
        const [result] = await pool.query(
            `INSERT INTO offers (title, code, discount_type, discount_value, target_role, starts_at, ends_at, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
            [title, String(code).toUpperCase(), discountType, Number(discountValue), targetRole, startsAt || null, endsAt || null]
        );
        await writeAudit(req, 'offer.created', { offerId: result.insertId, code: String(code).toUpperCase() });
        const [rows] = await pool.query('SELECT * FROM offers WHERE id = ?', [result.insertId]);
        res.status(201).json({ offer: rows[0], message: 'Offer created successfully.' });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            throw new HttpError(409, 'Offer code already exists.');
        }
        throw error;
    }
};

exports.updateOfferStatus = async (req, res) => {
    const pool = getPool();
    const { id } = req.params;
    const { isActive } = req.body;
    const active = Number(Boolean(isActive));

    const [result] = await pool.query('UPDATE offers SET is_active = ? WHERE id = ?', [active, Number(id)]);
    if (result.affectedRows === 0) {
        throw new HttpError(404, 'Offer not found.');
    }

    await writeAudit(req, 'offer.status_updated', { offerId: Number(id), isActive: active });
    const [rows] = await pool.query('SELECT * FROM offers WHERE id = ?', [Number(id)]);
    res.json({ offer: rows[0], message: 'Offer status updated successfully.' });
};

exports.updateRefundStatus = async (req, res) => {
    const pool = getPool();
    const { id } = req.params;
    const { status } = req.body;
    const validStatuses = ['requested', 'processing', 'approved', 'rejected', 'paid'];

    if (!validStatuses.includes(status)) {
        throw new HttpError(400, 'Invalid refund status.');
    }

    const [result] = await pool.query('UPDATE refunds SET status = ? WHERE id = ?', [status, Number(id)]);
    if (result.affectedRows === 0) {
        throw new HttpError(404, 'Refund not found.');
    }

    await writeAudit(req, 'refund.status_updated', { refundId: Number(id), status });
    const [rows] = await pool.query('SELECT * FROM refunds WHERE id = ?', [Number(id)]);
    res.json({ refund: rows[0], message: 'Refund status updated successfully.' });
};

exports.updateSupportTicket = async (req, res) => {
    const pool = getPool();
    const { id } = req.params;
    const { status, priority } = req.body;
    const fields = [];
    const params = [];

    if (status) {
        const validStatuses = ['open', 'in_progress', 'resolved', 'closed'];
        if (!validStatuses.includes(status)) {
            throw new HttpError(400, 'Invalid ticket status.');
        }
        fields.push('status = ?');
        params.push(status);
    }

    if (priority) {
        const validPriorities = ['normal', 'high', 'urgent'];
        if (!validPriorities.includes(priority)) {
            throw new HttpError(400, 'Invalid ticket priority.');
        }
        fields.push('priority = ?');
        params.push(priority);
    }

    if (!fields.length) {
        throw new HttpError(400, 'Status or priority is required.');
    }

    params.push(Number(id));
    const [result] = await pool.query(`UPDATE support_tickets SET ${fields.join(', ')} WHERE id = ?`, params);
    if (result.affectedRows === 0) {
        throw new HttpError(404, 'Support ticket not found.');
    }

    await writeAudit(req, 'support.ticket_updated', { ticketId: Number(id), status, priority });
    const [rows] = await pool.query('SELECT * FROM support_tickets WHERE id = ?', [Number(id)]);
    res.json({ ticket: rows[0], message: 'Support ticket updated successfully.' });
};

exports.sendGlobalNotification = async (req, res) => {
    const pool = getPool();
    const { title, message, targetRole = null } = req.body;

    if (!title || !message) {
        throw new HttpError(400, 'Title and message are required.');
    }

    const isGlobal = !targetRole || targetRole === 'all';

    if (isGlobal) {
        await pool.query(
            'INSERT INTO notifications (user_id, title, message, type, is_read) VALUES (NULL, ?, ?, "system", 0)',
            [title, message]
        );
        await writeAudit(req, 'notification.broadcasted', { targetRole: 'all', title });
        res.json({ message: 'Global notification broadcasted successfully.' });
    } else {
        const [users] = await pool.query('SELECT id FROM users WHERE role = ?', [targetRole]);
        if (users.length) {
            const values = users.map(user => [user.id, title, message, 'system', 0]);
            await pool.query(
                'INSERT INTO notifications (user_id, title, message, type, is_read) VALUES ?',
                [values]
            );
        }
        await writeAudit(req, 'notification.broadcasted', { targetRole, users: users.length, title });
        res.json({ message: `Notification sent to ${users.length} users with role ${targetRole}.` });
    }
};

exports.trackBookingByPnr = async (req, res) => {
    const pool = getPool();
    const { pnr } = req.params;
    if (!pnr) {
        throw new HttpError(400, 'PNR number is required.');
    }

    const [rows] = await pool.query(
        `SELECT bookings.*, users.fullName, users.email, users.phone
         FROM bookings
         LEFT JOIN users ON users.id = bookings.user_id
         WHERE bookings.pnr = ?
         LIMIT 1`,
        [pnr]
    );

    if (rows.length === 0) {
        throw new HttpError(404, `Booking with PNR ${pnr} not found.`);
    }

    const booking = rows[0];
    
    // Fetch passengers list if any
    const [passengers] = await pool.query(
        'SELECT * FROM passengers WHERE booking_id = ?',
        [booking.id]
    );

    res.json({
        booking: {
            id: booking.id,
            userId: booking.user_id,
            fullName: booking.fullName,
            email: booking.email,
            phone: booking.phone,
            bookingType: booking.booking_type,
            pnr: booking.pnr,
            status: booking.status || 'confirmed',
            details: parseDetails(booking.details),
            createdAt: booking.created_at,
            passengers: passengers.map(p => ({
                name: p.full_name,
                age: p.age,
                gender: p.gender,
                seat: p.seat_no,
                documentNo: p.document_no
            }))
        }
    });
};
