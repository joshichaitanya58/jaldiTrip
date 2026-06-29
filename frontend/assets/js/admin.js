let adminState = {
    activeModule: 'overview',
    operations: null,
    analytics: null,
    users: [],
    bookings: [],
    moduleQuery: '',
    globalQuery: '',
    userRole: '',
    bookingStatus: '',
    lastUpdated: null
};

let adminRevenueChart = null;
let adminRefreshTimer = null;

const BOOKING_STATUSES = ['pending', 'confirmed', 'cancel_requested', 'cancelled', 'completed'];
const USER_ROLES = ['guest', 'user', 'premium', 'admin'];
const REFUND_STATUSES = ['requested', 'processing', 'approved', 'rejected', 'paid'];
const TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
const TICKET_PRIORITIES = ['normal', 'high', 'urgent'];

function byId(id) {
    return document.getElementById(id);
}

function escapeHtml(value = '') {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function formatNumber(value) {
    return Number(value || 0).toLocaleString('en-IN');
}

function formatDate(value) {
    if (!value) return 'N/A';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'N/A';
    return date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function toTitle(value = '') {
    return String(value || '')
        .replace(/_/g, ' ')
        .replace(/\b\w/g, char => char.toUpperCase());
}

function buildQuery(params) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && String(value).trim() !== '') {
            query.set(key, value);
        }
    });
    return query.toString();
}

function statusClass(status = '') {
    const normalized = String(status).toLowerCase();
    if (['confirmed', 'success', 'approved', 'paid', 'resolved', 'completed', 'live'].includes(normalized)) return 'status-success';
    if (['pending', 'processing', 'open', 'in_progress', 'needs review'].includes(normalized)) return 'status-warning';
    if (['cancelled', 'failed', 'rejected', 'closed'].includes(normalized)) return 'status-danger';
    return '';
}

function selectOptions(values, selected) {
    return values.map(value => `<option value="${escapeHtml(value)}" ${value === selected ? 'selected' : ''}>${toTitle(value)}</option>`).join('');
}

function detailRoute(details = {}) {
    return details.route
        || [details.from, details.to].filter(Boolean).join(' -> ')
        || details.city
        || details.destination
        || details.name
        || 'Booking details';
}

function bookingAmount(booking = {}) {
    const details = booking.details || {};
    return Number(details.total || details.price || details.fare || 0);
}

function metricMarkup(icon, label, value, note = '') {
    return `
        <article class="metric-card admin-metric-card">
            <i class="bi ${icon}"></i>
            <div>
                <span>${escapeHtml(label)}</span>
                <strong>${escapeHtml(value)}</strong>
                ${note ? `<small>${escapeHtml(note)}</small>` : ''}
            </div>
        </article>
    `;
}

function renderEmpty(title, message, icon = 'bi-inbox') {
    return `
        <div class="empty-panel admin-empty">
            <i class="bi ${icon}"></i>
            <h5 class="mt-3 mb-1">${escapeHtml(title)}</h5>
            <p class="muted mb-0">${escapeHtml(message)}</p>
        </div>
    `;
}

function notify(title, message, type = 'success') {
    if (typeof Swal !== 'undefined') {
        Swal.fire({ title, text: message, icon: type, timer: 1700, showConfirmButton: false });
    } else {
        alert(`${title}: ${message}`);
    }
}

async function verifyAdminSession() {
    try {
        const { user } = await API.request('/auth/me');
        if (user.role !== 'admin') {
            API.clearSession();
            window.location.href = '/pages/login.html?role=admin';
            return null;
        }

        API.setSession({ token: API.token, user });
        return user;
    } catch (error) {
        API.clearSession();
        window.location.href = '/pages/login.html?role=admin';
        return null;
    }
}

async function loadAdminData({ silent = false } = {}) {
    if (!silent) setLiveStatus('Syncing', 'status-warning');

    const userQuery = buildQuery({ q: adminState.globalQuery, role: adminState.userRole, limit: 80 });
    const bookingQuery = buildQuery({ q: adminState.globalQuery, status: adminState.bookingStatus, limit: 80 });

    const [operations, analytics, usersData, bookingsData] = await Promise.all([
        API.request('/admin/operations'),
        API.request('/admin/analytics'),
        API.request(`/admin/users${userQuery ? `?${userQuery}` : ''}`),
        API.request(`/admin/bookings${bookingQuery ? `?${bookingQuery}` : ''}`)
    ]);

    adminState.operations = operations;
    adminState.analytics = analytics;
    adminState.users = usersData.users || [];
    adminState.bookings = bookingsData.bookings || [];
    adminState.lastUpdated = new Date();

    renderAdminDashboard();
    setLiveStatus(`Live ${adminState.lastUpdated.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`, 'status-success');
}

function setLiveStatus(text, className = '') {
    const target = byId('adminLiveStatus');
    if (!target) return;
    target.className = `live-pill ${className}`.trim();
    target.innerHTML = `<i class="bi bi-broadcast"></i> ${escapeHtml(text)}`;
}

function renderAdminDashboard() {
    renderMetrics();
    renderModules();
    renderRevenueChart();
    renderLatestBookings();
    renderWorkspace();
}

function renderMetrics() {
    const target = byId('adminMetrics');
    const metrics = adminState.operations?.metrics || {};
    if (!target) return;

    target.innerHTML = `
        ${metricMarkup('bi-people-fill', 'Total users', formatNumber(metrics.totalUsers), 'registered')}
        ${metricMarkup('bi-ticket-perforated-fill', 'Bookings', formatNumber(metrics.totalBookings), 'all modules')}
        ${metricMarkup('bi-currency-rupee', 'Revenue', formatMoney(metrics.revenue), 'estimated')}
        ${metricMarkup('bi-arrow-counterclockwise', 'Open refunds', formatNumber(metrics.openRefunds), 'needs action')}
    `;
}

function renderModules() {
    const target = byId('adminModules');
    const metrics = adminState.operations?.metrics || {};
    const modules = [
        {
            slug: 'overview',
            label: 'Operations Overview',
            icon: 'bi-speedometer2',
            status: 'Live',
            note: 'System snapshot',
            count: Number(metrics.totalBookings || 0) + Number(metrics.totalUsers || 0)
        },
        ...(adminState.operations?.modules || [])
    ];
    if (!target) return;

    const filtered = modules.filter(module => module.label.toLowerCase().includes(adminState.moduleQuery.toLowerCase()));
    target.innerHTML = filtered.length ? filtered.map(module => `
        <button type="button" class="module-card admin-module-tile ${module.slug === adminState.activeModule ? 'active' : ''}" data-module="${escapeHtml(module.slug)}">
            <div class="d-flex justify-content-between gap-3">
                <div class="feature-icon admin-feature-icon"><i class="bi ${escapeHtml(module.icon || 'bi-command')}"></i></div>
                <span class="status-pill ${statusClass(module.status)}">${escapeHtml(module.status || 'Live')}</span>
            </div>
            <h5>${escapeHtml(module.label)}</h5>
            <p class="muted mb-3">${escapeHtml(module.note || 'Live records')}</p>
            <strong>${formatNumber(module.count)}</strong>
        </button>
    `).join('') : renderEmpty('No module found', 'Try another search keyword.', 'bi-search');
}

function renderRevenueChart() {
    const container = byId('revenueChart');
    if (!container || typeof ApexCharts === 'undefined') return;

    const mix = adminState.analytics?.revenueMix?.length
        ? adminState.analytics.revenueMix
        : (adminState.operations?.bookingTypes || []);
    const series = mix.length ? mix.map(item => Number(item.value || 0)) : [1];
    const labels = mix.length ? mix.map(item => toTitle(item.label)) : ['No bookings'];

    if (adminRevenueChart) {
        adminRevenueChart.updateOptions({ labels });
        adminRevenueChart.updateSeries(series);
        return;
    }

    adminRevenueChart = new ApexCharts(container, {
        series,
        labels,
        chart: { type: 'donut', height: 280, fontFamily: 'Poppins, sans-serif' },
        colors: ['#f97316', '#0f766e', '#2563eb', '#eab308', '#ec4899', '#7c3aed'],
        plotOptions: { pie: { donut: { size: '70%' } } },
        dataLabels: { enabled: false },
        stroke: { width: 0 },
        legend: { position: 'bottom' }
    });
    adminRevenueChart.render();
}

function bookingLine(item) {
    const route = detailRoute(item.details || {});
    return `
        <article class="result-card admin-mini-card">
            <div class="d-flex flex-wrap justify-content-between gap-2 align-items-start">
                <div>
                    <strong>${escapeHtml(toTitle(item.bookingType || item.booking_type || 'Booking'))}</strong>
                    <p class="muted mb-1">${escapeHtml(route)}</p>
                    <small class="muted">${escapeHtml(item.fullName || 'Unknown user')}</small>
                </div>
                <div class="text-end">
                    <span class="status-pill ${statusClass(item.status)}">${escapeHtml(toTitle(item.status || 'confirmed'))}</span>
                    <div class="small fw-bold mt-2">${formatMoney(bookingAmount(item))}</div>
                </div>
            </div>
        </article>
    `;
}

function renderLatestBookings() {
    const target = byId('adminBookings');
    if (!target) return;
    const bookings = adminState.operations?.bookings || adminState.bookings || [];
    target.innerHTML = bookings.length
        ? bookings.slice(0, 6).map(bookingLine).join('')
        : '<p class="muted mb-0">No bookings yet.</p>';
}

function setWorkspaceTitle(title, subtitle) {
    const target = byId('adminWorkspaceSubtitle');
    if (target) target.textContent = subtitle || title;
}

function renderWorkspace() {
    const target = byId('adminWorkspace');
    if (!target || !adminState.operations) return;

    const slug = adminState.activeModule;
    const module = adminState.operations.modules.find(item => item.slug === slug);
    setWorkspaceTitle(module?.label || 'Operations Overview', module ? module.note : 'Live system snapshot and action center.');

    if (slug === 'overview') return renderOverview(target);
    if (slug === 'users' || slug === 'roles') return renderUsersPanel(target);
    if (slug === 'bookings') return renderBookingsPanel(target);
    if (slug === 'track-pnr') return renderTrackPnrPanel(target);
    if (slug === 'offers' || slug === 'coupons') return renderOffersPanel(target);
    if (slug === 'refunds') return renderRefundsPanel(target);
    if (slug === 'notifications') return renderNotificationsPanel(target);
    if (slug === 'support') return renderSupportPanel(target);
    if (slug === 'reports') return renderReportsPanel(target);
    if (slug === 'settings') return renderSettingsPanel(target);
    if (slug === 'content') return renderContentPanel(target);
    if (['flights', 'trains', 'buses', 'hotels', 'packages'].includes(slug)) return renderInventoryPanel(target, slug);
    return renderOverview(target);
}

function renderTrackPnrPanel(target) {
    target.innerHTML = `
        <div class="panel panel-light p-4 rounded-3 border bg-white shadow-sm">
            <div class="row justify-content-center py-4">
                <div class="col-md-8 col-lg-6 text-center">
                    <div class="mb-3">
                        <span class="d-inline-flex align-items-center justify-content-center bg-orange-subtle rounded-circle" style="width: 70px; height: 70px; background-color: #ffeedd;">
                            <i class="bi bi-search text-orange" style="font-size: 2.25rem; color: #f97316;"></i>
                        </span>
                    </div>
                    <h3 class="fw-bold text-dark mb-2">Track Trip Details</h3>
                    <p class="muted mb-4">Enter a unique JaldiTrip PNR number below to fetch real-time booking status, traveler information, and full route details.</p>
                    
                    <form id="trackPnrForm" onsubmit="event.preventDefault(); window.trackPnrAction();" class="d-flex gap-2 justify-content-center">
                        <input type="text" id="trackPnrInput" class="form-control form-control-lg border fw-bold text-center text-uppercase font-monospace bg-light" placeholder="JT123456" style="max-width: 250px; font-size: 1.25rem; border-color: #e2e8f0;" required>
                        <button type="submit" class="btn btn-orange btn-lg fw-semibold" id="trackPnrSubmitBtn">
                            <i class="bi bi-compass-fill"></i> Track
                        </button>
                    </form>
                </div>
            </div>
            
            <div id="trackPnrResultContainer" class="mt-4"></div>
        </div>
    `;
}

function renderPnrResult(booking) {
    const details = booking.details || {};
    const route = detailRoute(details);

    let passengersHtml = '<p class="text-muted small mt-2">No passenger records found.</p>';
    if (booking.passengers && booking.passengers.length > 0) {
        passengersHtml = `
            <div class="table-responsive border rounded mt-3">
                <table class="table table-hover mb-0" style="font-size: 0.9rem;">
                    <thead class="table-light">
                        <tr>
                            <th>#</th>
                            <th>Passenger Name</th>
                            <th>Age</th>
                            <th>Gender</th>
                            <th>Seat No</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${booking.passengers.map((p, i) => `
                            <tr>
                                <td>${i + 1}</td>
                                <td><strong>${escapeHtml(p.name)}</strong></td>
                                <td>${escapeHtml(p.age)}</td>
                                <td><span class="badge bg-light text-dark border">${escapeHtml(p.gender || 'N/A')}</span></td>
                                <td><span class="badge bg-warning-subtle text-dark fw-bold border border-warning">${escapeHtml(p.seat || 'Auto-allocated')}</span></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    const detailConfig = {
        flights: [
            { label: 'Airline', value: details.provider }, { label: 'Flight Number', value: details.name },
            { label: 'Route', value: `${details.from || 'N/A'} &rarr; ${details.to || 'N/A'}` }, { label: 'Seat Class', value: details.class || 'Economy' },
            { label: 'Departure Date', value: formatDate(details.departureDate || details.date) }, { label: 'Stops', value: details.stops === 0 ? 'Non-stop' : (details.stops || 'N/A') }
        ],
        trains: [
            { label: 'Train', value: `${details.name || 'N/A'} (${details.provider || 'N/A'})` }, { label: 'Route', value: `${details.from || 'N/A'} &rarr; ${details.to || 'N/A'}` },
            { label: 'Class Code', value: details.class }, { label: 'Departure Date', value: formatDate(details.departureDate || details.date) }
        ],
        buses: [
            { label: 'Bus Operator', value: details.provider }, { label: 'Bus Type', value: details.name },
            { label: 'Route', value: `${details.from || 'N/A'} &rarr; ${details.to || 'N/A'}` }, { label: 'Departure Date', value: formatDate(details.departureDate || details.date) }
        ],
        hotels: [
            { label: 'Hotel Name', value: details.name }, { label: 'City', value: details.city || details.provider },
            { label: 'Rating', value: `<span class="text-warning"><i class="bi bi-star-fill"></i> ${escapeHtml(details.rating || '4.5')} / 5</span>` }, { label: 'Address', value: details.address }
        ],
        packages: [
            { label: 'Package Title', value: details.name || details.provider }, { label: 'Destination', value: details.destination || details.route },
            { label: 'Duration', value: details.duration }, { label: 'Theme', value: details.theme }
        ]
    };

    const detailsHtml = (detailConfig[booking.bookingType] || []).map(item => `<div class="col-sm-6"><strong>${item.label}:</strong> ${item.value || 'N/A'}</div>`).join('');

    return `
        <div class="card border border-light shadow-sm rounded-3 mt-4" style="background: #fdfdfd;">
            <div class="card-header bg-white border-bottom py-3 d-flex flex-wrap align-items-center justify-content-between gap-3">
                <div>
                    <div class="d-flex align-items-center gap-2">
                        <span class="badge bg-secondary text-uppercase font-monospace px-2 py-1.5" style="letter-spacing: 0.5px;">PNR: ${booking.pnr}</span>
                        <span class="status-pill ${statusClass(booking.status)}">${escapeHtml(toTitle(booking.status))}</span>
                        <span class="badge bg-light text-dark border text-uppercase">${escapeHtml(booking.bookingType)}</span>
                    </div>
                    <h4 class="fw-bold mb-0 mt-2 text-dark">#${booking.id} - ${escapeHtml(route)}</h4>
                </div>
                <div class="d-flex align-items-center gap-2"><label class="small fw-semibold text-secondary">Update Status:</label><select class="form-select form-select-sm booking-status-select" data-booking-id="${escapeHtml(booking.id)}" data-current-status="${escapeHtml(booking.status)}" style="width: auto;">${selectOptions(BOOKING_STATUSES, booking.status)}</select></div>
            </div>
            <div class="card-body"><div class="row g-4"><div class="col-md-6 border-md-end border-light"><h5 class="fw-bold text-dark mb-3"><i class="bi bi-compass-fill text-orange me-2"></i>Trip Details</h5><div class="row g-3">${detailsHtml}</div></div><div class="col-md-6"><h5 class="fw-bold text-dark mb-3"><i class="bi bi-person-fill text-primary me-2"></i>Customer Info</h5><div class="row g-3"><div class="col-sm-12"><strong>Full Name:</strong> ${escapeHtml(booking.fullName || 'N/A')}</div><div class="col-sm-12"><strong>Email:</strong> ${escapeHtml(booking.email || 'N/A')}</div><div class="col-sm-12"><strong>Phone:</strong> ${escapeHtml(booking.phone || 'N/A')}</div><div class="col-sm-12"><strong>Booking Date:</strong> ${formatDate(booking.createdAt)}</div><div class="col-sm-12"><strong>Total Fare Paid:</strong> <strong class="text-success">${formatMoney(bookingAmount(booking))}</strong></div></div></div></div><div class="mt-4"><h5 class="fw-bold text-dark mb-3"><i class="bi bi-people-fill text-success me-2"></i>Passenger Details</h5>${passengersHtml}</div></div>
        </div>
    `;
}

window.trackPnrAction = async function() {
    const input = byId('trackPnrInput');
    const container = byId('trackPnrResultContainer');
    const submitBtn = byId('trackPnrSubmitBtn');
    if (!input || !container) return;

    const pnr = input.value.trim().toUpperCase();
    if (!pnr) return;

    const originalBtnHtml = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Tracking...';
    container.innerHTML = `
        <div class="text-center py-5">
            <div class="spinner-border text-orange" role="status"></div>
            <p class="muted mt-3">Fetching PNR records...</p>
        </div>
    `;

    try {
        const data = await API.request(`/admin/bookings/track/${pnr}`);
        container.innerHTML = renderPnrResult(data.booking);
    } catch (error) {
        container.innerHTML = `
            <div class="alert alert-danger text-center p-4 border-0 shadow-sm rounded-3 mt-4">
                <i class="bi bi-exclamation-triangle-fill fs-2 text-danger mb-2"></i>
                <h5 class="fw-bold mb-1">Tracking Failed</h5>
                <p class="mb-0 text-secondary">${escapeHtml(error.message || 'Unable to track this PNR. Please check and try again.')}</p>
            </div>
        `;
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHtml;
    }
}

function renderOverview(target) {
    const operations = adminState.operations;
    target.innerHTML = `
        <div class="admin-overview-grid">
            ${miniPanel('Booking Status', statusBars(operations.bookingStatuses), 'bi-activity')}
            ${miniPanel('Role Mix', statusBars(operations.roles), 'bi-person-badge')}
            ${miniPanel('System Health', systemHealthMarkup(operations.system), 'bi-heart-pulse')}
        </div>
        <div class="admin-section-grid mt-4">
            ${activityPanel('Recent Payments', operations.payments, paymentRow)}
            ${activityPanel('Audit Trail', operations.auditLogs, auditRow)}
        </div>
    `;
}

function miniPanel(title, content, icon) {
    return `
        <section class="admin-subpanel">
            <div class="d-flex align-items-center gap-2 mb-3">
                <span class="admin-subpanel-icon"><i class="bi ${icon}"></i></span>
                <h5 class="mb-0">${escapeHtml(title)}</h5>
            </div>
            ${content}
        </section>
    `;
}

function statusBars(items = []) {
    if (!items.length) return '<p class="muted mb-0">No data available.</p>';
    const max = Math.max(...items.map(item => Number(item.value || 0)), 1);
    return items.map(item => {
        const percent = Math.max(8, Math.round((Number(item.value || 0) / max) * 100));
        return `
            <div class="admin-bar-row">
                <div class="d-flex justify-content-between gap-3">
                    <span>${escapeHtml(toTitle(item.label))}</span>
                    <strong>${formatNumber(item.value)}</strong>
                </div>
                <div class="admin-bar-track"><span style="width:${percent}%"></span></div>
            </div>
        `;
    }).join('');
}

function systemHealthMarkup(system = {}) {
    return `
        <div class="admin-health-list">
            <span><i class="bi bi-database-check"></i> Database <strong>${escapeHtml(toTitle(system.database || 'online'))}</strong></span>
            <span><i class="bi bi-clock-history"></i> Server <strong>${formatDate(system.serverTime)}</strong></span>
            <span><i class="bi bi-shield-check"></i> Rate limit <strong>${formatNumber(system.rateLimit)}</strong></span>
            <span><i class="bi bi-arrow-repeat"></i> Auto refresh <strong>${formatNumber(system.pollSeconds || 20)}s</strong></span>
        </div>
    `;
}

function activityPanel(title, records, rowRenderer) {
    return `
        <section class="admin-subpanel">
            <h5 class="mb-3">${escapeHtml(title)}</h5>
            <div class="admin-activity-list">
                ${records?.length ? records.slice(0, 8).map(rowRenderer).join('') : '<p class="muted mb-0">No records yet.</p>'}
            </div>
        </section>
    `;
}

function paymentRow(payment) {
    return `
        <div class="admin-activity-row">
            <div>
                <strong>${escapeHtml(payment.fullName || 'Customer')}</strong>
                <small>${escapeHtml(toTitle(payment.method || 'Payment'))} - ${escapeHtml(toTitle(payment.booking_type || 'Booking'))}</small>
            </div>
            <div class="text-end">
                <span class="status-pill ${statusClass(payment.status)}">${escapeHtml(toTitle(payment.status || 'pending'))}</span>
                <strong>${formatMoney(payment.amount)}</strong>
            </div>
        </div>
    `;
}

function auditRow(log) {
    return `
        <div class="admin-activity-row">
            <div>
                <strong>${escapeHtml(toTitle(log.action || 'Admin action'))}</strong>
                <small>${escapeHtml(log.fullName || 'Admin')} - ${formatDate(log.created_at)}</small>
            </div>
            <span class="status-pill">Audit</span>
        </div>
    `;
}

function renderUsersPanel(target) {
    target.innerHTML = `
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead>
                    <tr><th>ID</th><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Membership</th><th>Bookings</th></tr>
                </thead>
                <tbody>
                    ${adminState.users.length ? adminState.users.map(userRow).join('') : '<tr><td colspan="7">No users found.</td></tr>'}
                </tbody>
            </table>
        </div>
    `;
}

function userRow(user) {
    const isSelf = Number(user.id) === Number(API.user?.id);
    return `
        <tr>
            <td>#${escapeHtml(user.id)}</td>
            <td><strong>${escapeHtml(user.fullName || 'Traveler')}</strong><br><small class="muted">${formatDate(user.createdAt)}</small></td>
            <td>${escapeHtml(user.email || 'N/A')}</td>
            <td>${escapeHtml(user.phone || 'N/A')}</td>
            <td>
                <select class="form-select form-select-sm role-select" data-user-id="${escapeHtml(user.id)}" data-current-role="${escapeHtml(user.role || 'user')}" ${isSelf ? 'disabled title="You cannot change your own role here."' : ''}>
                    ${selectOptions(USER_ROLES, user.role || 'user')}
                </select>
            </td>
            <td><span class="status-pill">${escapeHtml(toTitle(user.membership || 'normal'))}</span></td>
            <td><strong>${formatNumber(user.totalBookings)}</strong></td>
        </tr>
    `;
}

function renderBookingsPanel(target) {
    target.innerHTML = `
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead>
                    <tr><th>Booking</th><th>Customer</th><th>Route/details</th><th>Amount</th><th>Status</th><th>Created</th></tr>
                </thead>
                <tbody>
                    ${adminState.bookings.length ? adminState.bookings.map(bookingRow).join('') : '<tr><td colspan="6">No bookings found.</td></tr>'}
                </tbody>
            </table>
        </div>
    `;
}

function bookingRow(booking) {
    return `
        <tr>
            <td><strong>#${escapeHtml(booking.id)}</strong><br><small class="muted">${escapeHtml(toTitle(booking.bookingType || 'Booking'))}</small></td>
            <td><strong>${escapeHtml(booking.fullName || 'Unknown')}</strong><br><small class="muted">${escapeHtml(booking.email || '')}</small></td>
            <td>${escapeHtml(detailRoute(booking.details || {}))}</td>
            <td><strong>${formatMoney(bookingAmount(booking))}</strong></td>
            <td>
                <select class="form-select form-select-sm booking-status-select" data-booking-id="${escapeHtml(booking.id)}" data-current-status="${escapeHtml(booking.status || 'confirmed')}">
                    ${selectOptions(BOOKING_STATUSES, booking.status || 'confirmed')}
                </select>
            </td>
            <td>${formatDate(booking.createdAt)}</td>
        </tr>
    `;
}

function renderOffersPanel(target) {
    const offers = adminState.operations.offers || [];
    target.innerHTML = `
        <form class="admin-form-grid mb-4" id="createOfferForm">
            <input class="form-control" name="title" placeholder="Offer title" required>
            <input class="form-control" name="code" placeholder="Coupon code" required>
            <select class="form-select" name="discountType" required>
                <option value="percent">Percent</option>
                <option value="flat">Flat</option>
            </select>
            <input class="form-control" name="discountValue" type="number" min="1" step="1" placeholder="Value" required>
            <select class="form-select" name="targetRole" required>
                <option value="all">All Users</option>
                <option value="premium">Premium Only</option>
                <option value="normal">Normal Users Only</option>
            </select>
            <button class="btn btn-orange" type="submit"><i class="bi bi-plus-circle"></i> Add Offer</button>
        </form>
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead><tr><th>Offer</th><th>Code</th><th>Discount</th><th>Status</th><th>Created</th><th>Action</th></tr></thead>
                <tbody>${offers.length ? offers.map(offerRow).join('') : '<tr><td colspan="6">No offers found.</td></tr>'}</tbody>
            </table>
        </div>
    `;
}

function offerRow(offer) {
    const active = Number(offer.is_active) === 1;
    return `
        <tr>
            <td><strong>${escapeHtml(offer.title)}</strong></td>
            <td><code>${escapeHtml(offer.code)}</code></td>
            <td>${escapeHtml(toTitle(offer.discount_type))} - <strong>${escapeHtml(offer.discount_value)}</strong><br><small class="text-muted badge bg-light border">${escapeHtml(toTitle(offer.target_role || 'All'))}</small></td>
            <td><span class="status-pill ${active ? 'status-success' : 'status-danger'}">${active ? 'Active' : 'Inactive'}</span></td>
            <td>${formatDate(offer.created_at)}</td>
            <td><button type="button" class="btn btn-sm btn-outline-primary offer-toggle" data-offer-id="${escapeHtml(offer.id)}" data-active="${active ? '0' : '1'}">${active ? 'Disable' : 'Enable'}</button></td>
        </tr>
    `;
}

function renderRefundsPanel(target) {
    const refunds = adminState.operations.refunds || [];
    target.innerHTML = `
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead><tr><th>Refund</th><th>Customer</th><th>Booking</th><th>Amount</th><th>Reason</th><th>Status</th></tr></thead>
                <tbody>${refunds.length ? refunds.map(refundRow).join('') : '<tr><td colspan="6">No refunds found.</td></tr>'}</tbody>
            </table>
        </div>
    `;
}

function refundRow(refund) {
    return `
        <tr>
            <td>#${escapeHtml(refund.id)}<br><small class="muted">${formatDate(refund.created_at)}</small></td>
            <td><strong>${escapeHtml(refund.fullName || 'Customer')}</strong><br><small class="muted">${escapeHtml(refund.email || '')}</small></td>
            <td>#${escapeHtml(refund.booking_id)} ${escapeHtml(toTitle(refund.booking_type || 'Booking'))}</td>
            <td><strong>${formatMoney(refund.amount)}</strong></td>
            <td>${escapeHtml(refund.reason || 'Cancellation request')}</td>
            <td>
                <select class="form-select form-select-sm refund-status-select" data-refund-id="${escapeHtml(refund.id)}" data-current-status="${escapeHtml(refund.status)}">
                    ${selectOptions(REFUND_STATUSES, refund.status)}
                </select>
            </td>
        </tr>
    `;
}

function renderNotificationsPanel(target) {
    const notifications = adminState.operations.notifications || [];
    target.innerHTML = `
        <form class="admin-broadcast-form mb-4" id="broadcastForm">
            <input class="form-control" name="title" placeholder="Notification title" required>
            <select class="form-select" name="targetRole">
                <option value="all">All users</option>
                ${USER_ROLES.map(role => `<option value="${role}">${toTitle(role)}</option>`).join('')}
            </select>
            <textarea class="form-control" name="message" rows="2" placeholder="Message" required></textarea>
            <button class="btn btn-orange" type="submit"><i class="bi bi-megaphone"></i> Broadcast</button>
        </form>
        <div class="admin-activity-list">
            ${notifications.length ? notifications.map(notificationRow).join('') : '<p class="muted mb-0">No notifications sent yet.</p>'}
        </div>
    `;
}

function notificationRow(notification) {
    return `
        <div class="admin-activity-row">
            <div>
                <strong>${escapeHtml(notification.title)}</strong>
                <small>${escapeHtml(notification.message)} - ${formatDate(notification.created_at)}</small>
            </div>
            <span class="status-pill">${escapeHtml(toTitle(notification.type || 'system'))}</span>
        </div>
    `;
}

function renderReportsPanel(target) {
    const metrics = adminState.operations.metrics;
    target.innerHTML = `
        <div class="admin-report-grid">
            ${metricMarkup('bi-people-fill', 'Users', formatNumber(metrics.totalUsers), 'current')}
            ${metricMarkup('bi-ticket-perforated-fill', 'Bookings', formatNumber(metrics.totalBookings), 'current')}
            ${metricMarkup('bi-currency-rupee', 'Revenue', formatMoney(metrics.revenue), 'estimated')}
        </div>
        <div class="d-flex flex-wrap gap-2 mt-4">
            <button class="btn btn-orange" type="button" onclick="window.generateReport()"><i class="bi bi-printer"></i> Print Report</button>
            <button class="btn btn-line" type="button" id="exportBookingsCsv"><i class="bi bi-download"></i> Export Bookings CSV</button>
            <button class="btn btn-line" type="button" id="exportUsersCsv"><i class="bi bi-download"></i> Export Users CSV</button>
        </div>
    `;
}

function renderSettingsPanel(target) {
    target.innerHTML = `
        <div class="admin-overview-grid">
            ${miniPanel('Runtime', systemHealthMarkup(adminState.operations.system), 'bi-sliders2')}
            ${miniPanel('Audit Trail', (adminState.operations.auditLogs || []).slice(0, 6).map(auditRow).join('') || '<p class="muted mb-0">No audit logs.</p>', 'bi-clipboard-check')}
            ${miniPanel('Admin Tools', `
                <div class="d-grid gap-2">
                    <button class="btn btn-line" type="button" id="adminRefreshNow"><i class="bi bi-arrow-clockwise"></i> Force Refresh</button>
                    <button class="btn btn-line" type="button" onclick="window.openBroadcastNotification()"><i class="bi bi-megaphone"></i> Test Broadcast</button>
                    <a class="btn btn-line" href="/pages/dashboard.html"><i class="bi bi-person"></i> User Dashboard</a>
                </div>
            `, 'bi-tools')}
        </div>
    `;
}

function renderContentPanel(target) {
    target.innerHTML = `
        <div class="admin-section-grid">
            ${activityPanel('Packages', adminState.operations.inventory.packages.records, inventoryRow)}
            ${activityPanel('Hotels', adminState.operations.inventory.hotels.records, inventoryRow)}
            ${activityPanel('Reviews', adminState.operations.reviews, reviewRow)}
        </div>
    `;
}

function renderInventoryPanel(target, type) {
    const inventory = adminState.operations.inventory[type] || { total: 0, records: [] };
    target.innerHTML = `
        <div class="admin-report-grid mb-4">
            ${metricMarkup('bi-box-seam', `${toTitle(type)} records`, formatNumber(inventory.total), 'inventory')}
            ${metricMarkup('bi-check-circle', 'Available', formatNumber(inventory.available ?? inventory.active ?? inventory.averageRating ?? 0), type === 'hotels' ? 'avg rating' : 'capacity')}
        </div>
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead><tr><th>ID</th><th>Name</th><th>Provider</th><th>Route / Location</th><th>Price</th><th>Extra</th></tr></thead>
                <tbody>${inventory.records.length ? inventory.records.map(inventoryTableRow).join('') : '<tr><td colspan="6">No inventory found.</td></tr>'}</tbody>
            </table>
        </div>
    `;
}

function inventoryTableRow(item) {
    return `
        <tr>
            <td>#${escapeHtml(item.id)}</td>
            <td><strong>${escapeHtml(item.name || 'Inventory')}</strong></td>
            <td>${escapeHtml(item.provider || 'JaldiTrip')}</td>
            <td>${escapeHtml(item.route || 'N/A')}</td>
            <td><strong>${formatMoney(item.price)}</strong></td>
            <td>${escapeHtml(item.capacity ?? item.duration ?? item.theme ?? item.rating ?? 'N/A')}</td>
        </tr>
    `;
}

function inventoryRow(item) {
    return `
        <div class="admin-activity-row">
            <div>
                <strong>${escapeHtml(item.name || 'Content')}</strong>
                <small>${escapeHtml(item.route || item.provider || 'JaldiTrip')}</small>
            </div>
            <strong>${formatMoney(item.price)}</strong>
        </div>
    `;
}

function reviewRow(review) {
    return `
        <div class="admin-activity-row">
            <div>
                <strong>${escapeHtml(review.fullName || 'Traveler')}</strong>
                <small>${escapeHtml(review.comment || 'No comment')}</small>
            </div>
            <span class="status-pill">${escapeHtml(review.rating)} / 5</span>
        </div>
    `;
}

function renderSupportPanel(target) {
    const tickets = adminState.operations.supportTickets || [];
    target.innerHTML = `
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead><tr><th>Ticket</th><th>User</th><th>Message</th><th>Priority</th><th>Status</th></tr></thead>
                <tbody>${tickets.length ? tickets.map(ticketRow).join('') : '<tr><td colspan="5">No support tickets found.</td></tr>'}</tbody>
            </table>
        </div>
    `;
}

function ticketRow(ticket) {
    return `
        <tr>
            <td><strong>#${escapeHtml(ticket.id)} ${escapeHtml(ticket.subject)}</strong><br><small class="muted">${formatDate(ticket.created_at)}</small></td>
            <td>${escapeHtml(ticket.fullName || 'Traveler')}<br><small class="muted">${escapeHtml(ticket.email || '')}</small></td>
            <td>${escapeHtml(ticket.message || '')}</td>
            <td>
                <select class="form-select form-select-sm ticket-priority-select" data-ticket-id="${escapeHtml(ticket.id)}" data-current-priority="${escapeHtml(ticket.priority || 'normal')}">
                    ${selectOptions(TICKET_PRIORITIES, ticket.priority || 'normal')}
                </select>
            </td>
            <td>
                <select class="form-select form-select-sm ticket-status-select" data-ticket-id="${escapeHtml(ticket.id)}" data-current-status="${escapeHtml(ticket.status || 'open')}">
                    ${selectOptions(TICKET_STATUSES, ticket.status || 'open')}
                </select>
            </td>
        </tr>
    `;
}

async function refreshAfterAction(message) {
    await loadAdminData({ silent: true });
    if (message) notify('Updated', message, 'success');
}

async function updateEntity(select, endpoint, payloadKey) {
    const newValue = select.value;
    const current = select.dataset.currentStatus || select.dataset.currentPriority || select.dataset.currentRole;
    if (newValue === current) return;

    select.disabled = true;
    try {
        await API.request(endpoint, {
            method: 'PUT',
            body: JSON.stringify({ [payloadKey]: newValue })
        });
        await refreshAfterAction('Record updated successfully.');
    } catch (error) {
        select.value = current;
        notify('Update failed', error.message, 'error');
    } finally {
        select.disabled = false;
    }
}

async function createOffer(form) {
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());
    try {
        await API.request('/admin/offers', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        form.reset();
        await refreshAfterAction('Offer created.');
    } catch (error) {
        notify('Unable to create offer', error.message, 'error');
    }
}

async function toggleOffer(button) {
    button.disabled = true;
    try {
        await API.request(`/admin/offers/${button.dataset.offerId}/status`, {
            method: 'PUT',
            body: JSON.stringify({ isActive: button.dataset.active === '1' })
        });
        await refreshAfterAction('Offer status updated.');
    } catch (error) {
        notify('Unable to update offer', error.message, 'error');
    } finally {
        button.disabled = false;
    }
}

async function sendBroadcast(form) {
    const payload = Object.fromEntries(new FormData(form).entries());
    try {
        await API.request('/admin/notify', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        form.reset();
        await refreshAfterAction('Notification broadcasted.');
    } catch (error) {
        notify('Unable to broadcast', error.message, 'error');
    }
}

function exportCsv(filename, rows) {
    if (!rows.length) {
        notify('No data', 'There are no records to export.', 'warning');
        return;
    }

    const headers = Object.keys(rows[0]);
    const csv = [
        headers.join(','),
        ...rows.map(row => headers.map(header => `"${String(row[header] ?? '').replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
}

function exportBookingsCsv() {
    exportCsv('jalditrip-bookings.csv', adminState.bookings.map(booking => ({
        id: booking.id,
        type: booking.bookingType,
        customer: booking.fullName,
        email: booking.email,
        route: detailRoute(booking.details || {}),
        amount: bookingAmount(booking),
        status: booking.status,
        createdAt: booking.createdAt
    })));
}

function exportUsersCsv() {
    exportCsv('jalditrip-users.csv', adminState.users.map(user => ({
        id: user.id,
        name: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        membership: user.membership,
        bookings: user.totalBookings
    })));
}

const debouncedReload = debounce(() => {
    loadAdminData({ silent: true }).catch(error => setLiveStatus(error.message, 'status-danger'));
}, 350);

document.addEventListener('input', event => {
    if (event.target.id === 'adminModuleSearch') {
        adminState.moduleQuery = event.target.value.trim();
        renderModules();
    }

    if (event.target.id === 'adminGlobalSearch') {
        adminState.globalQuery = event.target.value.trim();
        debouncedReload();
    }
});

document.addEventListener('change', event => {
    if (event.target.id === 'adminBookingStatusFilter') {
        adminState.bookingStatus = event.target.value;
        debouncedReload();
    }

    if (event.target.id === 'adminUserRoleFilter') {
        adminState.userRole = event.target.value;
        debouncedReload();
    }

    if (event.target.classList.contains('role-select')) updateEntity(event.target, `/admin/users/${event.target.dataset.userId}/role`, 'role');
    if (event.target.classList.contains('booking-status-select')) updateEntity(event.target, `/admin/bookings/${event.target.dataset.bookingId}/status`, 'status');
    if (event.target.classList.contains('refund-status-select')) updateEntity(event.target, `/admin/refunds/${event.target.dataset.refundId}/status`, 'status');
    if (event.target.classList.contains('ticket-status-select')) updateEntity(event.target, `/admin/support/${event.target.dataset.ticketId}`, 'status');
    if (event.target.classList.contains('ticket-priority-select')) updateEntity(event.target, `/admin/support/${event.target.dataset.ticketId}`, 'priority');
});

document.addEventListener('click', event => {
    const moduleButton = event.target.closest('[data-module]');
    if (moduleButton) {
        adminState.activeModule = moduleButton.dataset.module;
        renderModules();
        renderWorkspace();
        byId('adminWorkspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    if (event.target.closest('#adminRefreshBtn') || event.target.closest('#adminRefreshNow')) {
        loadAdminData().catch(error => {
            setLiveStatus('Error', 'status-danger');
            notify('Refresh failed', error.message, 'error');
        });
    }

    const offerButton = event.target.closest('.offer-toggle');
    if (offerButton) toggleOffer(offerButton);

    if (event.target.closest('#exportBookingsCsv')) exportBookingsCsv();
    if (event.target.closest('#exportUsersCsv')) exportUsersCsv();
});

document.addEventListener('submit', event => {
    if (event.target.id === 'createOfferForm') {
        event.preventDefault();
        createOffer(event.target);
    }

    if (event.target.id === 'broadcastForm') {
        event.preventDefault();
        sendBroadcast(event.target);
    }
});

document.getElementById('logoutBtn')?.addEventListener('click', () => {
    API.clearSession();
    window.location.href = '/';
});

document.addEventListener('DOMContentLoaded', async () => {
    if (!requireLogin()) return;

    if ((API.user?.role || 'user') !== 'admin') {
        window.location.href = '/pages/dashboard.html';
        return;
    }

    const currentAdmin = await verifyAdminSession();
    if (!currentAdmin) return;

    try {
        adminState.activeModule = 'overview';
        await loadAdminData();
        adminRefreshTimer = setInterval(() => {
            loadAdminData({ silent: true }).catch(error => setLiveStatus(error.message, 'status-danger'));
        }, 600000);
    } catch (error) {
        document.querySelector('main').innerHTML = `
            <div class="container py-4">
                <div class="panel panel-light text-center">
                    <i class="bi bi-exclamation-triangle text-orange fs-1"></i>
                    <h4 class="mt-3">Admin data could not load</h4>
                    <p class="muted mb-3">${escapeHtml(error.message)}</p>
                    <a class="btn btn-orange" href="/pages/dashboard.html">Back to dashboard</a>
                </div>
            </div>
        `;
    }
});

window.addEventListener('beforeunload', () => {
    if (adminRefreshTimer) clearInterval(adminRefreshTimer);
});

window.generateReport = function() {
    if (!adminState.operations) {
        notify('No data available', 'Analytics data is not loaded yet.', 'warning');
        return;
    }

    const metrics = adminState.operations.metrics;
    const bookingsRows = (adminState.bookings || []).map(booking => `
        <tr>
            <td>#${escapeHtml(booking.id)}</td>
            <td>${escapeHtml(toTitle(booking.bookingType || 'Booking'))}</td>
            <td>${escapeHtml(booking.fullName || 'Unknown')}</td>
            <td>${escapeHtml(detailRoute(booking.details || {}))}</td>
            <td>${escapeHtml(toTitle(booking.status || 'confirmed'))}</td>
            <td align="right">${formatMoney(bookingAmount(booking))}</td>
        </tr>
    `).join('') || '<tr><td colspan="6" align="center">No bookings found</td></tr>';

    const usersRows = (adminState.users || []).map(user => `
        <tr>
            <td>#${escapeHtml(user.id)}</td>
            <td>${escapeHtml(user.fullName || 'N/A')}</td>
            <td>${escapeHtml(user.email || 'N/A')}</td>
            <td>${escapeHtml(user.phone || 'N/A')}</td>
            <td>${escapeHtml(toTitle(user.role || 'user'))}</td>
            <td align="right">${formatNumber(user.totalBookings)}</td>
        </tr>
    `).join('') || '<tr><td colspan="6" align="center">No users found</td></tr>';

    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>JaldiTrip_Admin_Report_${new Date().toISOString().slice(0, 10)}</title>
            <style>
                body { font-family: Segoe UI, Arial, sans-serif; padding: 30px; color: #1e293b; line-height: 1.45; }
                .report-header { border-bottom: 3px solid #f97316; padding-bottom: 15px; margin-bottom: 25px; }
                .report-title { font-size: 28px; font-weight: 800; margin: 0; }
                .summary-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 28px; }
                .summary-card { background: #f8fafc; border: 1px solid #e2e8f0; padding: 14px; border-radius: 8px; }
                .summary-card span { font-size: 12px; text-transform: uppercase; color: #64748b; }
                .summary-card strong { display: block; font-size: 22px; margin-top: 5px; }
                table { width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 13px; }
                th, td { text-align: left; padding: 10px; border-bottom: 1px solid #e2e8f0; }
                th { background: #f1f5f9; color: #475569; }
                h3 { margin-top: 28px; }
                @media print { body { padding: 0; } }
            </style>
        </head>
        <body>
            <div class="report-header">
                <div class="report-title">JaldiTrip Administrative Report</div>
                <div>Generated on ${new Date().toLocaleString('en-IN')}</div>
            </div>
            <div class="summary-grid">
                <div class="summary-card"><span>Total Users</span><strong>${formatNumber(metrics.totalUsers)}</strong></div>
                <div class="summary-card"><span>Total Bookings</span><strong>${formatNumber(metrics.totalBookings)}</strong></div>
                <div class="summary-card"><span>Estimated Revenue</span><strong>${formatMoney(metrics.revenue)}</strong></div>
            </div>
            <h3>Bookings</h3>
            <table><thead><tr><th>ID</th><th>Type</th><th>Customer</th><th>Route</th><th>Status</th><th style="text-align:right;">Amount</th></tr></thead><tbody>${bookingsRows}</tbody></table>
            <h3>Users</h3>
            <table><thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th style="text-align:right;">Bookings</th></tr></thead><tbody>${usersRows}</tbody></table>
            <script>window.onload = function() { window.print(); };</script>
        </body>
        </html>
    `);
    printWindow.document.close();
};

window.openBroadcastNotification = function() {
    if (typeof Swal === 'undefined') {
        adminState.activeModule = 'notifications';
        renderModules();
        renderWorkspace();
        return;
    }

    Swal.fire({
        title: '<i class="bi bi-megaphone-fill text-orange me-2"></i>Broadcast Notification',
        html: `
            <div class="mb-3 text-start">
                <label class="form-label small fw-bold">Title</label>
                <input id="notifyTitle" class="form-control bg-light" placeholder="Notification Title">
            </div>
            <div class="mb-3 text-start">
                <label class="form-label small fw-bold">Target Audience</label>
                <select id="notifyTargetRole" class="form-select bg-light">
                    <option value="all">All Users</option>
                    ${USER_ROLES.map(role => `<option value="${role}">${toTitle(role)}</option>`).join('')}
                </select>
            </div>
            <div class="text-start">
                <label class="form-label small fw-bold">Message</label>
                <textarea id="notifyMessage" class="form-control bg-light" rows="3" placeholder="Enter message..."></textarea>
            </div>
        `,
        showCancelButton: true,
        confirmButtonText: 'Broadcast',
        confirmButtonColor: '#f97316',
        preConfirm: async () => {
            const title = byId('notifyTitle').value.trim();
            const targetRole = byId('notifyTargetRole').value;
            const message = byId('notifyMessage').value.trim();
            if (!title || !message) {
                Swal.showValidationMessage('Title and message are required');
                return false;
            }
            try {
                await API.request('/admin/notify', {
                    method: 'POST',
                    body: JSON.stringify({ title, message, targetRole })
                });
                return true;
            } catch (error) {
                Swal.showValidationMessage(error.message || 'Failed to send notification');
                return false;
            }
        }
    }).then(async result => {
        if (result.isConfirmed) {
            await refreshAfterAction('Notification sent.');
        }
    });
};
