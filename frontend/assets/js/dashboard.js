let dashboardData = null;

function safeText(value, fallback = 'Not available') {
    return value || fallback;
}

function iconCard(icon, title, value, note = '', targetSection = '') {
    const clickAction = targetSection ? `onclick="navigateToDashboardSection('${targetSection}')" style="cursor: pointer;"` : '';
    return `
        <div class="metric-card glass-card tilt-card-dynamic bg-white shadow-sm border border-light" ${clickAction}>
            <i class="bi ${icon}"></i>
            <div>
                <span class="text-dark fw-semibold">${title}</span>
                <strong class="text-dark fs-5 d-block lh-1 mt-1">${value}</strong>
                ${note ? `<small class="text-secondary fw-medium">${note}</small>` : ''}
            </div>
        </div>
    `;
}

window.updateUnreadBadge = function() {
    const badge = document.getElementById('unreadBadge');
    if (!badge || !dashboardData || !dashboardData.notifications) return;
    
    let readIds = [];
    try { readIds = JSON.parse(localStorage.getItem('jaldi_read_notifs')) || []; } catch(e) {}
    
    let unseenCount = 0;
    dashboardData.notifications.forEach(n => {
        const uniqueId = n.id || (n.title + n.message);
        if (!readIds.includes(uniqueId) && !n.is_read) unseenCount++;
    });

    if (unseenCount > 0) {
        badge.classList.remove('d-none', 'p-1');
        badge.classList.add('p-0');
        badge.innerHTML = `<span style="font-size: 0.7rem; font-weight: bold; color: white; display: flex; align-items: center; justify-content: center; min-width: 18px; height: 18px; border-radius: 50%; padding: 0 4px;">${unseenCount > 9 ? '9+' : unseenCount}</span><span class="visually-hidden">unread</span>`;
    } else {
        badge.classList.add('d-none');
    }
};

window.navigateToDashboardSection = function(section) {
    if (section === 'notifications') {
        if (dashboardData && dashboardData.notifications) {
            let readIds = [];
            try { readIds = JSON.parse(localStorage.getItem('jaldi_read_notifs')) || []; } catch(e) {}
            dashboardData.notifications.forEach(n => {
                const uniqueId = n.id || (n.title + n.message);
                if (!readIds.includes(uniqueId)) readIds.push(uniqueId);
                n.is_read = 1;
            });
            localStorage.setItem('jaldi_read_notifs', JSON.stringify(readIds));
        }
        if (window.updateUnreadBadge) window.updateUnreadBadge();
    }
    const btn = document.querySelector(`[data-section="${section}"]`);
    if (btn) {
        btn.click();
    } else {
        document.querySelectorAll('[data-section]').forEach(item => item.classList.remove('active'));
        history.replaceState(null, '', `#${section}`);
        renderSection(section);
    }
};

function featureCard(icon, title, text, action = '', onclickAction = '') {
    const clickHandler = onclickAction ? `onclick="${onclickAction}" style="cursor: pointer;"` : '';
    return `
        <article class="module-card glass-card tilt-card-dynamic bg-white shadow-sm border border-light" ${clickHandler}>
            <div class="feature-icon"><i class="bi ${icon}"></i></div>
            <h5 class="text-dark fw-bold mb-2">${title}</h5>
            <p class="text-dark mb-2">${text}</p>
            ${action}
        </article>
    `;
}

function renderTravelMap() {
    return `
        <div class="panel glass-panel bg-white shadow-sm border-0 p-4 rounded-4 mt-4">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 border-bottom pb-3 mb-3">
                <div>
                    <h4 class="text-dark fw-bold mb-1"><i class="bi bi-map-fill text-success me-2"></i>Live Travel Map</h4>
                    <p class="text-secondary small fw-medium mb-0">Explore interactive map for popular destinations in India.</p>
                </div>
                <a class="btn btn-line btn-sm" href="/pages/search.html"><i class="bi bi-compass"></i> Explore</a>
            </div>
            <div class="row g-2 mb-3 position-relative z-3">
                <div class="col-md-5">
                    <input type="text" id="mapSource" class="form-control bg-light border-0 fw-medium text-secondary" placeholder="Source City" list="mapCityList" autocomplete="off">
                </div>
                <div class="col-md-5">
                    <input type="text" id="mapDestination" class="form-control bg-light border-0 fw-medium text-secondary" placeholder="Destination City" list="mapCityList" autocomplete="off">
                </div>
                <div class="col-md-2">
                    <button id="drawRouteBtn" class="btn btn-orange w-100 fw-semibold"><i class="bi bi-cursor-fill me-1"></i>Route</button>
                </div>
            </div>
            <datalist id="mapCityList"></datalist>
            <div id="liveTravelMap" style="height: 380px; border-radius: 12px; z-index: 1; background: #f8f9fa;" class="w-100 border">
                <div class="d-flex h-100 align-items-center justify-content-center text-muted">
                    <div class="spinner-border spinner-border-sm me-2"></div> Loading interactive map...
                </div>
            </div>
            <div class="map-legend mt-3 d-flex flex-wrap gap-3 small fw-medium text-secondary">
                <span><i class="bi bi-geo-alt-fill text-orange"></i> Live Destinations</span>
                <span>Click on a marker to quickly search for that city.</span>
            </div>
        </div>
    `;
}

function bookingCard(booking) {
    const details = booking.details || {};
    const route = details.route || [details.from, details.to].filter(Boolean).join(' -> ') || details.city || details.name || 'Trip details';
    
    let passengersHtml = '';
    if (details.passengers && Array.isArray(details.passengers) && details.passengers.length > 0) {
        const pList = details.passengers.map(p => 
            `<span class="badge bg-white text-dark border fw-normal p-2"><i class="bi bi-person text-orange"></i> ${p.name} (${p.age}, ${p.gender})${p.seat ? ` &bull; <strong class="ms-1">Seat: ${p.seat}</strong>` : ''}</span>`
        ).join('');
        passengersHtml = `<div class="mt-3 p-2 bg-light border rounded"><div class="small text-muted mb-2 fw-bold text-uppercase tracking-wide" style="font-size: 0.7rem;">Passenger Details</div><div class="d-flex flex-wrap gap-2">${pList}</div></div>`;
    }

    let actionButtonsHtml = '';
    if (booking.status && booking.status.toLowerCase() === 'draft') {
        actionButtonsHtml = `
            <button class="btn btn-outline-primary btn-sm shadow-sm" type="button" onclick="window.location.href='/pages/search.html?action=draft&type=${booking.bookingType || 'flights'}'"><i class="bi bi-pencil-square me-1"></i> Edit Draft</button>
            <button class="btn btn-orange btn-sm shadow-sm" type="button" onclick="window.location.href='/pages/search.html?action=checkout&draftId=${booking.id}'"><i class="bi bi-check-circle me-1"></i> Confirm Booking</button>
        `;
    } else if (booking.status && booking.status.toLowerCase() === 'completed') {
        actionButtonsHtml = `
            <button class="btn btn-orange btn-sm shadow-sm" type="button" onclick="openReviewModal('${booking.id}')"><i class="bi bi-star-fill me-1"></i> Write a Review</button>
            <button class="btn btn-line btn-sm" type="button" onclick="downloadTicket('${booking.id}')"><i class="bi bi-download"></i> Ticket</button>
        `;
    } else {
        const canCancel = (booking.status || 'confirmed').toLowerCase() === 'confirmed' || (booking.status || 'confirmed').toLowerCase() === 'pending';
        actionButtonsHtml = `
            <button class="btn btn-line btn-sm" type="button" onclick="downloadTicket('${booking.id}')"><i class="bi bi-download"></i> Ticket</button>
            ${canCancel ? `<button class="btn btn-line btn-sm text-danger border-danger" type="button" onclick="window.cancelBooking('${booking.id}')"><i class="bi bi-x-circle"></i> Cancel</button>` : ''}
            <button class="btn btn-line btn-sm" type="button" onclick="window.checkRefund('${booking.id}')"><i class="bi bi-arrow-repeat"></i> Refund</button>
        `;
    }

    return `
        <article class="trip-card tilt-card-dynamic bg-white shadow-sm border border-light">
            <span class="status-pill"><i class="bi bi-check-circle"></i> ${booking.status || 'confirmed'}</span>
            <span class="trip-type">${booking.bookingType || booking.booking_type || 'booking'}</span>
            <h5 class="text-dark fw-bold mt-2">${safeText(details.name || details.provider, 'JaldiTrip Booking')}</h5>
            <p class="text-dark mb-2">${route}</p>
            <div class="trip-meta d-flex flex-wrap align-items-center gap-3">
                <span class="text-dark fw-medium"><i class="bi bi-calendar-event text-primary me-1"></i>${safeText(details.departureDate || details.date, 'Flexible')}</span>
                <span class="text-dark fw-medium"><i class="bi bi-currency-rupee text-success me-1"></i>${formatMoney(details.total || details.price || 0)}</span>
                ${booking.pnr ? `<span class="badge bg-secondary text-white font-monospace px-2 py-1.5" style="font-size: 0.75rem;"><i class="bi bi-ticket-detailed me-1"></i>PNR: ${booking.pnr}</span>` : ''}
            </div>
            ${passengersHtml}
            <div class="d-flex flex-wrap gap-2 mt-3">
                ${actionButtonsHtml}
            </div>
        </article>
    `;
}

function renderOverview() {
    const bookings = dashboardData.bookingHistory || [];

    let recentSearchesHtml = '';
    if (dashboardData.recentSearches && dashboardData.recentSearches.length > 0) {
        const searchChips = dashboardData.recentSearches.map(s => {
            const query = s.query || {};
            const params = new URLSearchParams({ type: s.type, ...query });
            const text = query.to ? `${query.from || ''} → ${query.to}` : (query.from || s.type);
            const icon = s.type === 'flights' ? 'airplane' : s.type === 'trains' ? 'train-front' : s.type === 'buses' ? 'bus-front' : s.type === 'hotels' ? 'building' : 'suitcase';
            return `<a href="/pages/search.html?${params.toString()}" class="btn btn-line btn-sm shadow-sm"><i class="bi bi-${icon} me-2"></i>${text}</a>`;
        }).join('');

        recentSearchesHtml = `
            <div class="d-flex align-items-center gap-2 border-bottom pb-3 mb-3">
                <h5 class="fw-bold text-dark mb-0"><i class="bi bi-arrow-counterclockwise text-primary me-2"></i>Recent Searches</h5>
            </div>
            <div class="d-flex flex-wrap gap-2">${searchChips}</div>`;
    }

    return `
    <div class="container-fluid px-2 px-md-3">

        <!-- TOP METRICS -->
        <div class="metric-grid mb-4">
            ${iconCard('bi-briefcase-fill text-primary', 'Bookings', bookings.length, 'history', 'history')}
            ${iconCard('bi-calendar2-check-fill text-success', 'Upcoming', dashboardData.upcomingTrips.length, 'next trips', 'upcoming')}
            ${iconCard('bi-wallet-fill text-warning', 'Wallet', formatMoney(dashboardData.wallet.balance), dashboardData.wallet.currency, 'wallet')}
            ${iconCard('bi-award-fill text-danger', 'Rewards', dashboardData.rewards.points, 'loyalty points', 'premium')}
        </div>

        <div class="row g-4">

            <!-- LEFT SECTION -->
            <div class="col-xl-8">

                ${recentSearchesHtml ? `
                <div class="panel glass-panel shadow-lg border-0 p-4 rounded-4 bg-white mb-4">
                    ${recentSearchesHtml}
                </div>
                ` : ''}

                <div class="panel glass-panel shadow-lg border-0 p-4 rounded-4 bg-white">

                    <!-- HEADER -->
                    <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 pb-3 border-bottom">
                        <h3 class="mb-2 fw-bold text-dark">
                            <i class="bi bi-grid-fill text-warning me-2"></i>
                            Quick Actions
                        </h3>

                        <span class="badge bg-warning-subtle text-dark px-3 py-2 rounded-pill fw-semibold">
                            <i class="bi bi-stars me-1"></i>
                            Personalized
                        </span>
                    </div>

                    <!-- FEATURE GRID -->
                    <div class="row g-4">

                        <div class="col-md-6">
                            ${featureCard(
                                'bi-airplane text-primary',
                                'Book Flight',
                                'One-way, round-trip, multi-city bookings with fare breakdown and seat selection.',
                                '<a class="btn btn-primary btn-sm w-100 mt-3 rounded-pill fw-semibold" href="/pages/search.html?type=flights"><i class="bi bi-search"></i> Search Flights</a>'
                            )}
                        </div>

                        <div class="col-md-6">
                            ${featureCard(
                                'bi-train-front text-success',
                                'Train Tools',
                                'Check PNR status, seat availability, boarding station and train schedules.',
                                '<a class="btn btn-success btn-sm w-100 mt-3 rounded-pill fw-semibold" href="/pages/search.html?type=trains"><i class="bi bi-search"></i> Search Trains</a>'
                            )}
                        </div>

                        <div class="col-md-6">
                            ${featureCard(
                                'bi-bus-front text-danger',
                                'Bus Booking',
                                'Visual seat map, sleeper/AC filters and live boarding point details.',
                                '<a class="btn btn-danger btn-sm w-100 mt-3 rounded-pill fw-semibold" href="/pages/search.html?type=buses"><i class="bi bi-search"></i> Search Buses</a>'
                            )}
                        </div>

                        <div class="col-md-6">
                            ${featureCard(
                                'bi-building text-info',
                                'Hotels',
                                'Browse hotels with images, amenities, reviews and nearby attractions.',
                                '<a class="btn btn-info btn-sm text-white w-100 mt-3 rounded-pill fw-semibold" href="/pages/search.html?type=hotels"><i class="bi bi-search"></i> Search Hotels</a>'
                            )}
                        </div>

                        <div class="col-md-6">
                            ${featureCard(
                                'bi-suitcase-lg text-warning',
                                'Packages',
                                'Destination-wise holiday packages with offers and trip duration filters.',
                                '<a class="btn btn-warning btn-sm w-100 mt-3 rounded-pill fw-semibold" href="/pages/search.html?type=packages"><i class="bi bi-globe"></i> Explore Packages</a>'
                            )}
                        </div>

                    </div>
                </div>
            </div>

            <!-- RIGHT SECTION -->
            <div class="col-xl-4">

                <div class="panel glass-panel shadow-lg border-0 p-4 rounded-4 bg-white h-100">

                    <div class="d-flex align-items-center justify-content-between border-bottom pb-3 mb-4">
                        <h4 class="fw-bold text-dark mb-0">
                            <i class="bi bi-lightbulb-fill text-warning me-2"></i>
                            Smart Suggestions
                        </h4>

                        <span class="badge bg-primary-subtle text-primary rounded-pill px-3 py-2">
                            AI Picks
                        </span>
                    </div>

                    <div class="assistant-card p-4 rounded-4 border border-primary-subtle bg-primary-subtle mb-4">
                        <div class="d-flex gap-3 align-items-start">
                            <div class="assistant-icon d-flex align-items-center justify-content-center flex-shrink-0" style="width: 48px; height: 48px;">
                                <i class="bi bi-robot fs-4"></i>
                            </div>
                            <div class="flex-grow-1">
                                <h5 class="mb-2 fw-bold text-dark">Travel Assistant</h5>
                                <p class="text-secondary mb-3 small text-wrap text-break">Ask for itinerary ideas, destination recommendations and travel budgets without leaving your dashboard.</p>
                                <button class="btn btn-dark btn-sm rounded-pill fw-semibold" type="button" onclick="openDashboardAiChat()"><i class="bi bi-chat-dots me-2"></i> Ask AI</button>
                            </div>
                        </div>
                    </div>

                    <div class="d-flex flex-column gap-3">

                        ${dashboardData.travelAssistant.suggestions.map(item => `
                        <div class="suggestion-card p-3 rounded-4 shadow-sm bg-light border">
                            
                            <div class="d-flex gap-3 align-items-start">

                                <div class="icon-box bg-white shadow-sm rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style="width: 40px; height: 40px;">
                                    <i class="bi bi-stars text-primary"></i>
                                </div>

                                <div class="flex-grow-1">
                                    <p class="mb-0 text-dark small fw-semibold lh-base text-wrap text-break">
                                        ${item}
                                    </p>
                                </div>

                            </div>

                        </div>
                        `).join('')}

                        <!-- EXTRA CARDS -->

                        <div class="suggestion-card p-3 rounded-4 shadow-sm bg-light border">
                            <div class="d-flex gap-3 align-items-start">

                                <div class="icon-box bg-white shadow-sm rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style="width: 40px; height: 40px;">
                                    <i class="bi bi-bell-fill text-danger"></i>
                                </div>

                                <p class="mb-0 text-dark small fw-semibold lh-base flex-grow-1 text-wrap text-break">
                                    Set price alerts for saved routes to never miss a fare drop.
                                </p>

                            </div>
                        </div>

                        <div class="suggestion-card p-3 rounded-4 shadow-sm bg-light border">
                            <div class="d-flex gap-3 align-items-start">

                                <div class="icon-box bg-white shadow-sm rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style="width: 40px; height: 40px;">
                                    <i class="bi bi-shield-fill-plus text-success"></i>
                                </div>

                                <p class="mb-0 text-dark small fw-semibold lh-base flex-grow-1 text-wrap text-break">
                                    Add travel insurance during checkout for safer journeys.
                                </p>

                            </div>
                        </div>

                    </div>

                </div>
            </div>

        </div>
        ${renderTravelMap()}
    </div>
    `;
};

function renderHistory() {
    const bookings = dashboardData.bookingHistory || [];
    return `
        <div class="panel glass-panel bg-white shadow-sm border-0 p-4 rounded-4">
            <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 border-bottom pb-3">
                <div><h4 class="text-dark fw-bold mb-1"><i class="bi bi-clock-history text-primary me-2"></i>Booking History</h4><p class="text-secondary fw-medium small mb-0">Download tickets, request cancellation and track refunds.</p></div>
                <a class="btn btn-orange" href="/pages/search.html">New Booking</a>
            </div>
            <div class="trip-grid mt-4">
                ${bookings.length ? bookings.map(bookingCard).join('') : `<div class="empty-panel text-center py-5 border rounded-4 bg-light"><i class="bi bi-calendar-x fs-1 text-muted"></i><h5 class="text-dark mt-3 fw-bold">No bookings yet</h5><p class="text-secondary">Search and book your first trip.</p></div>`}
            </div>
        </div>
    `;
}

function renderUpcoming() {
    const trips = dashboardData.upcomingTrips || [];
    return `
        <div class="panel glass-panel bg-white shadow-sm border-0 p-4 rounded-4">
            <h4 class="text-dark fw-bold mb-4 border-bottom pb-3"><i class="bi bi-calendar2-check-fill text-success me-2"></i>Upcoming Trips</h4>
            <div class="trip-grid mt-4">
                ${trips.length ? trips.map(bookingCard).join('') : `
                    ${featureCard('bi-calendar-plus text-primary', 'No upcoming trips', 'Book flights, hotels, trains, buses or packages to see reminders here.', '<a class="btn btn-orange btn-sm w-100 mt-3 rounded-pill fw-semibold" href="/pages/search.html">Plan now</a>')}
                    ${featureCard('bi-alarm text-warning', 'Trip Reminders', 'Email, SMS and push reminders can be scheduled before travel.')}
                    ${featureCard('bi-map text-info', 'Nearby Places', 'Destination suggestions appear automatically for upcoming trips.')}
                `}
            </div>
        </div>
    `;
}

function renderWishlist() {
    const drafts = dashboardData.tripDrafts || [];
    const draftsHtml = drafts.length > 0 ? `<div class="trip-grid mt-4">${drafts.map(bookingCard).join('')}</div>` : `
        <div class="empty-panel text-center py-5 border rounded-4 bg-light mt-4">
            <i class="bi bi-heart fs-1 text-muted"></i>
            <h5 class="text-dark mt-3 fw-bold">Your Drafts & Wishlist is Empty</h5>
            <p class="text-secondary">Draft new trips or save destinations to see them here.</p>
        </div>`;
    return `<div class="panel glass-panel bg-white shadow-sm border-0 p-4 rounded-4 min-vh-100">
        <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 border-bottom pb-3">
            <h4 class="text-dark fw-bold mb-0"><i class="bi bi-heart-fill text-danger me-2"></i>Wishlist & Saved</h4>
            <a class="btn btn-orange btn-sm fw-semibold rounded-pill px-3 shadow-sm" href="/pages/search.html?action=draft&type=packages"><i class="bi bi-pencil-square me-1"></i> Draft New Trip</a>
        </div>
        ${draftsHtml}
    </div>`;
}

function renderWallet() {
    const txns = dashboardData.wallet.transactions || [];
    const txnsHtml = txns.length > 0 
        ? txns.map(tx => `
            <div class="d-flex justify-content-between align-items-center mb-3 pb-3 border-bottom">
                <div>
                    <strong class="d-block text-dark">${tx.description || (tx.type === 'credit' ? 'Added to Wallet' : 'Paid from Wallet')}</strong>
                    <small class="text-secondary fw-medium">${new Date(tx.created_at).toLocaleString()}</small>
                </div>
                <strong class="${tx.type === 'credit' ? 'text-success' : 'text-danger'}">
                    ${tx.type === 'credit' ? '+' : '-'}${formatMoney(tx.amount)}
                </strong>
            </div>
        `).join('')
        : '<p class="text-secondary fw-medium">No transactions yet.</p>';

    const activeOffers = dashboardData.offers || [];
    const couponsText = activeOffers.length > 0 
        ? `${activeOffers.map(o => o.code).slice(0, 3).join(', ')}${activeOffers.length > 3 ? ' and more' : ''} available.` 
        : 'JALDI30, TRIP2000 and premium-only coupons.';

    // Get the most recent booking to link to the refund check, as a fallback.
    const mostRecentBooking = (dashboardData.bookingHistory && dashboardData.bookingHistory.length > 0)
        ? dashboardData.bookingHistory[0]
        : null;

    return `<div class="row g-4">
        <div class="col-lg-5">
            ${featureCard('bi-wallet-fill text-warning', 'Wallet Balance', `${formatMoney(dashboardData.wallet.balance)} available for UPI, card, net banking and wallet payments.`, '<button class="btn btn-orange btn-sm w-100 mt-3 rounded-pill fw-semibold" type="button" onclick="handleAddMoney()">Add Money</button>')}
            <div class="panel glass-panel bg-white shadow-sm border-0 p-4 rounded-4 mt-4"><h5 class="mb-4 text-dark fw-bold"><i class="bi bi-receipt text-secondary me-2"></i>Recent Transactions</h5>${txnsHtml}</div>
        </div>
        <div class="col-lg-7">
            <div class="panel glass-panel bg-white shadow-sm border-0 p-4 rounded-4 h-100">
                <h4 class="text-dark fw-bold mb-4 border-bottom pb-3"><i class="bi bi-gift-fill text-danger me-2"></i>Offers & Rewards</h4>
                <div class="module-grid">
                    ${featureCard('bi-ticket-perforated-fill text-primary', 'Coupons', couponsText, '', 'window.openAllCouponsModal()')}
                    ${featureCard('bi-award-fill text-danger', 'Rewards', `${dashboardData.rewards.points} loyalty points earned.`, '', 'window.openRewardsModal()')}
                    ${featureCard('bi-receipt text-info', 'Invoices', 'Invoices generate after successful payments.', '', 'navigateToDashboardSection(\'history\')')}
                    ${featureCard('bi-arrow-repeat text-success', 'Refund Status', 'Check status of your most recent cancellation request.', '', mostRecentBooking ? `window.promptRefundCheck(${mostRecentBooking.id})` : 'navigateToDashboardSection(\'history\')')}
                </div>
            </div>
        </div>
    </div>`;

}

function renderNotifications() {
    const notifs = dashboardData.notifications || [];
    let readIds = [];
    try { readIds = JSON.parse(localStorage.getItem('jaldi_read_notifs')) || []; } catch(e) {}
    
    const notifsHtml = notifs.length > 0 
        ? notifs.map(item => {
            const uniqueId = item.id || (item.title + item.message);
            const isRead = item.is_read || readIds.includes(uniqueId);
            const isSystem = item.type === 'system';
            const isSuccess = item.type === 'success';
            const iconClass = isSuccess ? 'bi-check-circle-fill text-success' : isSystem ? 'bi-megaphone-fill text-primary' : 'bi-bell-fill text-warning';
            const timeStr = item.created_at ? new Date(item.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Just now';
            
            return `
                <div class="d-flex gap-3 align-items-start p-3 bg-white rounded-4 border shadow-sm mb-3 position-relative tilt-card-dynamic" style="overflow: hidden;">
                    ${!isRead ? '<div class="position-absolute top-0 start-0 h-100" style="width: 4px; background-color: #f97316;"></div>' : ''}
                    <div class="icon-box bg-light rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style="width: 48px; height: 48px;">
                        <i class="bi ${iconClass} fs-5"></i>
                    </div>
                    <div class="flex-grow-1">
                        <div class="d-flex justify-content-between align-items-center mb-1">
                            <strong class="text-dark fs-6">${safeText(item.title)}</strong>
                            <small class="text-muted" style="font-size: 0.75rem;"><i class="bi bi-clock me-1"></i>${timeStr}</small>
                        </div>
                        <p class="text-secondary small fw-medium mb-0 lh-base">${safeText(item.message)}</p>
                    </div>
                </div>
            `;
        }).join('')
        : '<div class="p-5 text-center bg-light rounded-4 border"><i class="bi bi-bell-slash fs-1 text-muted"></i><h5 class="mt-3 text-dark fw-bold">All caught up!</h5><p class="text-secondary mb-0">You have no new announcements.</p></div>';

    return `
    <div class="panel glass-panel bg-white shadow-sm border-0 p-4 rounded-4 min-vh-100">
        <div class="d-flex flex-wrap justify-content-between align-items-center border-bottom pb-3 mb-4">
            <h4 class="text-dark fw-bold mb-0"><i class="bi bi-bell-fill text-warning me-2"></i>Notification Center</h4>
            <span class="badge bg-primary-subtle text-primary rounded-pill px-3 py-2 fw-semibold"><i class="bi bi-broadcast me-1"></i>Live Updates</span>
        </div>
        
        <div class="notifications-list mb-5">
            ${notifsHtml}
        </div>

        <h5 class="text-dark fw-bold mb-3"><i class="bi bi-sliders text-secondary me-2"></i>Alert Preferences</h5>
        <div class="row g-3">
            <div class="col-md-4">
                <div class="d-flex justify-content-between align-items-center p-3 bg-light rounded-4 border">
                    <div class="d-flex gap-3 align-items-center">
                        <div class="bg-white p-2 rounded-circle shadow-sm d-flex align-items-center justify-content-center" style="width:36px; height:36px;"><i class="bi bi-envelope-fill text-primary"></i></div>
                        <span class="text-dark fw-medium small">Email Alerts</span>
                    </div>
                    <div class="form-check form-switch m-0"><input class="form-check-input" type="checkbox" checked disabled></div>
                </div>
            </div>
            <div class="col-md-4">
                <div class="d-flex justify-content-between align-items-center p-3 bg-light rounded-4 border">
                    <div class="d-flex gap-3 align-items-center">
                        <div class="bg-white p-2 rounded-circle shadow-sm d-flex align-items-center justify-content-center" style="width:36px; height:36px;"><i class="bi bi-phone-fill text-success"></i></div>
                        <span class="text-dark fw-medium small">SMS Updates</span>
                    </div>
                    <div class="form-check form-switch m-0"><input class="form-check-input" type="checkbox" checked disabled></div>
                </div>
            </div>
            <div class="col-md-4">
                <div class="d-flex justify-content-between align-items-center p-3 bg-light rounded-4 border">
                    <div class="d-flex gap-3 align-items-center">
                        <div class="bg-white p-2 rounded-circle shadow-sm d-flex align-items-center justify-content-center" style="width:36px; height:36px;"><i class="bi bi-app-indicator text-info"></i></div>
                        <span class="text-dark fw-medium small">Push Reminders</span>
                    </div>
                    <div class="form-check form-switch m-0"><input class="form-check-input" type="checkbox" checked disabled></div>
                </div>
            </div>
        </div>
    </div>`;
}

function renderSupport() {
    const isPremium = dashboardData?.membership === 'premium';
    return `<div class="panel glass-panel bg-white shadow-sm border-0 p-4 rounded-4">
        <h4 class="text-dark fw-bold mb-4 border-bottom pb-3"><i class="bi bi-headset text-primary me-2"></i>Help & Support</h4>
        <div class="module-grid">
            ${featureCard('bi-headset text-primary', 'Support Tickets', 'Create tickets for booking, cancellation, refund, payment and invoice issues.', '<button class="btn btn-orange btn-sm w-100 mt-3 rounded-pill fw-semibold" type="button" onclick="window.openCreateTicketModal()">Create Ticket</button>')}
            ${featureCard('bi-lightning-charge-fill text-warning', 'Priority Support', isPremium ? 'Premium priority queue is active. Click to create a ticket.' : 'Upgrade to premium for priority support.', '', isPremium ? 'window.openCreateTicketModal(true)' : 'window.openPremiumUpgradeModal()')}
            ${featureCard('bi-list-ul text-info', 'My Tickets', 'View the status and history of your raised support issues.', '', 'window.openMyTicketsModal()')}
            ${featureCard('bi-chat-dots-fill text-success', 'Chat Support', 'AI-assisted chat can route complex cases to support staff.', '', 'openDashboardAiChat()')}
        </div>
    </div>`;
}

function renderSettings() {
    const user = API.user || {};
    const passengers = user.savedPassengers || [];
    let savedPassengersHtml = passengers.length > 0 
        ? `<div class="mt-2 d-flex flex-wrap gap-2">${passengers.map((p, i) => `<span class="badge bg-light text-dark border fw-normal shadow-sm" style="cursor: pointer; transition: transform 0.2s;" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'" onclick="window.openManagePassengersModal(${i})" title="Click to view/edit details"><i class="bi bi-person text-primary me-1"></i> ${p.name}</span>`).join('')}</div>`
        : `<div class="mt-2 small text-muted">No passengers saved.</div>`;

    return `<div class="panel glass-panel bg-white shadow-sm border-0 p-4 rounded-4">
        <h4 class="text-dark fw-bold mb-4 border-bottom pb-3"><i class="bi bi-gear-fill text-secondary me-2"></i>Profile & Account Settings</h4>
        <form id="profileSettingsForm" onsubmit="event.preventDefault(); window.saveProfileSettings();">
            <div class="row g-4 mt-2 align-items-start">
                <div class="col-md-6"><label class="form-label text-dark fw-semibold mb-1">Full Name</label><input type="text" id="settingName" class="form-control bg-light" value="${safeText(user.fullName, '')}" required></div>
                <div class="col-md-6"><label class="form-label text-dark fw-semibold mb-1">Email <small class="text-muted fw-normal">(Read-only)</small></label><input type="email" class="form-control bg-light" value="${safeText(user.email, '')}" readonly disabled></div>
                <div class="col-md-6"><label class="form-label text-dark fw-semibold mb-1">Phone Number</label><input type="tel" id="settingPhone" class="form-control bg-light" value="${safeText(user.phone, '')}" placeholder="e.g. 9876543210"></div>
                <div class="col-md-6">
                    <label class="form-label text-dark fw-semibold d-block mb-1">Co-Travelers</label>
                    <button type="button" class="btn btn-outline-primary w-100 fw-semibold" onclick="window.openManagePassengersModal()"><i class="bi bi-people-fill me-2"></i> Manage Saved Passengers</button>
                    ${savedPassengersHtml}
                </div>
                <div class="col-12 mt-4"><button class="btn btn-orange px-4 py-2 fw-semibold rounded-pill" type="submit" id="saveSettingsBtn">Save Settings</button></div>
            </div>
        </form>
    </div>`;
}

function renderReminders() {
    return `<div class="panel glass-panel bg-white shadow-sm border-0 p-4 rounded-4">
        <h4 class="text-dark fw-bold mb-4 border-bottom pb-3"><i class="bi bi-alarm-fill text-warning me-2"></i>Trip Reminders</h4>
        <div class="module-grid">
            ${featureCard('bi-alarm-fill text-warning', 'Trip Reminders', 'Schedule pre-trip email, SMS and push alerts.', '', 'window.openReminderSettingsModal()')}
            ${featureCard('bi-calendar-heart text-danger', 'Travel Calendar', 'Upcoming trip calendar with boarding and check-in reminders.', '', 'navigateToDashboardSection(\'upcoming\')')}
            ${featureCard('bi-shield-plus text-success', 'Insurance Reminder', 'Suggest insurance during checkout and before travel.', '', 'window.openInsuranceInfoModal()')}
        </div>
    </div>`;
}

function renderReviews() {
    return `<div class="panel glass-panel bg-white shadow-sm border-0 p-4 rounded-4">
        <h4 class="text-dark fw-bold mb-4 border-bottom pb-3"><i class="bi bi-star-fill text-warning me-2"></i>Ratings & Reviews</h4>
        <div class="module-grid">
            ${featureCard('bi-star-fill text-warning', 'Ratings & Reviews', 'Rate flights, hotels, trains, buses and packages after completion.', '', 'window.openPlatformReviewModal()')}
            ${featureCard('bi-images text-info', 'Hotel Photos', 'Upload stay photos and review amenities.', '', 'window.openPhotoUploadModal()')}
            ${featureCard('bi-journal-richtext text-primary', 'Travel Blogs', 'Read and write destination stories from completed trips.', '', 'window.openTravelBlogModal()')}
        </div>
    </div>`;
}

function renderPassengers() {
    const user = API.user || {};
    const passengers = user.savedPassengers || [];
    let savedPassengersHtml = passengers.length > 0 
        ? `<div class="mt-2 d-flex flex-wrap gap-2">${passengers.map((p, i) => `<span class="badge bg-light text-dark border fw-normal shadow-sm" style="cursor: pointer; transition: transform 0.2s;" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'" onclick="window.openManagePassengersModal(${i})" title="Click to view/edit details"><i class="bi bi-person text-primary me-1"></i> ${p.name}</span>`).join('')}</div>`
        : `<div class="mt-2 small text-muted">No passengers saved.</div>`;

    return `<div class="panel glass-panel bg-white shadow-sm border-0 p-4 rounded-4">
        <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 border-bottom pb-3">
            <h4 class="text-dark fw-bold mb-0"><i class="bi bi-people-fill text-primary me-2"></i>Saved Passengers</h4>
            <button type="button" class="btn btn-orange fw-semibold" onclick="window.openManagePassengersModal()"><i class="bi bi-person-plus-fill me-2"></i> Add / Manage Passengers</button>
        </div>
        <p class="text-secondary">Here is a list of your co-travelers. Add or edit passengers here to make your booking process faster.</p>
        <div class="p-3 bg-light border rounded-3">${savedPassengersHtml}</div>
    </div>`;
}

function renderPassengers() {
    const user = API.user || {};
    const passengers = user.savedPassengers || [];
    let savedPassengersHtml = passengers.length > 0 
        ? `<div class="mt-2 d-flex flex-wrap gap-2">${passengers.map((p, i) => `<span class="badge bg-light text-dark border fw-normal shadow-sm" style="cursor: pointer; transition: transform 0.2s;" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'" onclick="window.openManagePassengersModal(${i})" title="Click to view/edit details"><i class="bi bi-person text-primary me-1"></i> ${p.name}</span>`).join('')}</div>`
        : `<div class="mt-2 small text-muted">No passengers saved.</div>`;

    return `<div class="panel glass-panel bg-white shadow-sm border-0 p-4 rounded-4">
        <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 border-bottom pb-3">
            <h4 class="text-dark fw-bold mb-0"><i class="bi bi-people-fill text-primary me-2"></i>Saved Passengers</h4>
            <button type="button" class="btn btn-orange fw-semibold" onclick="window.openManagePassengersModal()"><i class="bi bi-person-plus-fill me-2"></i> Add / Manage Passengers</button>
        </div>
        <p class="text-secondary">Here is a list of your co-travelers. Add or edit passengers here to make your booking process faster.</p>
        <div class="p-3 bg-light border rounded-3">${savedPassengersHtml}</div>
    </div>`;
}

function renderPremium() {
    const isPremium = dashboardData.membership === 'premium';
    let premiumStatusText = 'Upgrade to unlock premium travel tools.';
    
    if (isPremium) {
        if (dashboardData.premium.expiresAt) {
            const daysLeft = Math.max(0, Math.ceil((new Date(dashboardData.premium.expiresAt) - new Date()) / (1000 * 60 * 60 * 24)));
            premiumStatusText = `Active premium account. <strong class="text-orange">${daysLeft} days</strong> remaining.`;
        } else {
            premiumStatusText = 'Active premium account. Enjoy your perks!';
        }
    }

    return `<div class="panel glass-panel bg-white shadow-sm border-0 p-4 rounded-4">
        <h4 class="text-dark fw-bold mb-4 border-bottom pb-3"><i class="bi bi-gem text-primary me-2"></i>Premium Dashboard</h4>
        <div class="module-grid">
            ${featureCard('bi-gem text-primary', 'Premium Membership', premiumStatusText, isPremium ? '' : '<button class="btn btn-orange btn-sm w-100 mt-3 rounded-pill fw-semibold" type="button" onclick="event.stopPropagation(); window.openPremiumUpgradeModal()">Upgrade</button>', 'window.openPremiumUpgradeModal()')}
            ${featureCard('bi-lightning-charge-fill text-warning', 'Early Access Deals', isPremium ? 'Enabled for your account. Click to view live deals.' : 'Premium users get early access deals.', '', 'window.openEarlyAccessDeals()')}
            ${featureCard('bi-percent text-success', 'Exclusive Discounts', isPremium ? 'Premium coupons available. Click to reveal.' : 'Unlock exclusive discounts with premium.', '', 'window.openExclusiveDiscounts()')}
            ${featureCard('bi-person-heart text-danger', 'Personalized Recommendations', dashboardData.travelAssistant.suggestions.join(' '))}
            ${featureCard('bi-robot text-secondary', 'Travel Assistant', 'AI chatbot for itinerary, destination, hotel and budget suggestions.', '', 'openDashboardAiChat()')}
            ${featureCard('bi-trophy-fill text-warning', 'Loyalty Points', `${dashboardData.premium.loyaltyPoints || dashboardData.rewards.points} points available.`)}
        </div>
    </div>`;
}

const renderers = {
    overview: renderOverview,
    history: renderHistory,
    upcoming: renderUpcoming,
    wishlist: renderWishlist,
    wallet: renderWallet,
    notifications: renderNotifications,
    support: renderSupport,
    settings: renderSettings,
    reminders: renderReminders,
    passengers: renderPassengers,
    reviews: renderReviews,
    premium: renderPremium
};

function fallbackDashboardData(errorMessage = '') {
    const user = API.user || {};
    return {
        welcome: `Welcome back, ${user.fullName || 'Traveler'}`,
        role: user.role || 'user',
        membership: user.membership || 'normal',
        recentSearches: [],
        savedDestinations: ['Goa', 'Kerala', 'Jaipur'],
        upcomingTrips: [],
        bookingHistory: [],
        wishlist: [],
        wallet: { balance: 0, currency: 'INR', transactions: [] },
        rewards: { points: 250 },
        offers: [],
        supportTickets: [],
        notifications: [
            {
                title: errorMessage ? 'Dashboard API notice' : 'Welcome to JaldiTrip',
                message: errorMessage || 'Booking updates, reminders and offers will appear here.'
            }
        ],
        travelAssistant: {
            suggestions: ['Search a destination to get personalized recommendations.', 'Set price alerts for your next route.']
        },
        premium: {}
    };
}

function normalizeDashboardData(data) {
    const fallback = fallbackDashboardData();
    return {
        ...fallback,
        ...(data || {}),
        savedDestinations: data?.savedDestinations || fallback.savedDestinations,
        upcomingTrips: data?.upcomingTrips || [],
        bookingHistory: data?.bookingHistory || [],
        tripDrafts: data?.tripDrafts || [],
        wallet: { ...fallback.wallet, ...(data?.wallet || {}) },
        rewards: { ...fallback.rewards, ...(data?.rewards || {}) },
        offers: data?.offers || [],
        supportTickets: data?.supportTickets || [],
        notifications: data?.notifications?.length ? data.notifications : fallback.notifications,
        travelAssistant: { ...fallback.travelAssistant, ...(data?.travelAssistant || {}) },
        premium: data?.premium || {}
    };
}

function renderSection(section) {
    document.getElementById('dashboardContent').innerHTML = (renderers[section] || renderOverview)();
    
    if (section === 'overview' || !renderers[section]) {
        setTimeout(() => { if (window.initLiveMap) window.initLiveMap(); }, 150);
    }
}

window.initLiveMap = function() {
    const mapContainer = document.getElementById('liveTravelMap');
    if (!mapContainer) return;

    if (typeof L === 'undefined') {
        if (document.getElementById('leaflet-js-script')) return; // Prevent multiple injections
        
        const leafletCss = document.createElement('link');
        leafletCss.rel = 'stylesheet';
        leafletCss.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(leafletCss);

        const leafletJs = document.createElement('script');
        leafletJs.id = 'leaflet-js-script';
        leafletJs.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
        leafletJs.onload = renderLeafletMap;
        document.head.appendChild(leafletJs);
    } else {
        renderLeafletMap();
    }

    function renderLeafletMap() {
        if (mapContainer._leaflet_id) {
            mapContainer.innerHTML = '';
            mapContainer._leaflet_id = null;
        }
        setTimeout(() => {
            const map = L.map('liveTravelMap').setView([22.5937, 78.9629], 4);
            L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
                attribution: '&copy; OpenStreetMap',
                subdomains: 'abcd',
                maxZoom: 19
            }).addTo(map);

            const locations = [
                { lat: 28.6139, lng: 77.2090, label: 'Delhi', code: 'DEL', icon: 'bi-airplane-fill' },
                { lat: 19.0760, lng: 72.8777, label: 'Mumbai', code: 'BOM', icon: 'bi-building' },
                { lat: 12.9716, lng: 77.5946, label: 'Bengaluru', code: 'BLR', icon: 'bi-train-front-fill' },
                { lat: 17.3850, lng: 78.4867, label: 'Hyderabad', code: 'HYD', icon: 'bi-building' },
                { lat: 13.0827, lng: 80.2707, label: 'Chennai', code: 'MAA', icon: 'bi-airplane-fill' },
                { lat: 22.5726, lng: 88.3639, label: 'Kolkata', code: 'CCU', icon: 'bi-train-front-fill' },
                { lat: 15.2993, lng: 74.1240, label: 'Goa', code: 'GOI', icon: 'bi-bus-front-fill' },
                { lat: 26.9124, lng: 75.7873, label: 'Jaipur', code: 'JAI', icon: 'bi-geo-alt-fill' },
                { lat: 9.9312,  lng: 76.2673, label: 'Kochi', code: 'COK', icon: 'bi-geo-alt-fill' }
            ];

            locations.forEach(loc => {
                const iconHtml = `<div style="background:#f97316;color:white;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid white;box-shadow:0 3px 6px rgba(0,0,0,0.3);"><i class="bi ${loc.icon}" style="font-size:14px;"></i></div>`;
                const customIcon = L.divIcon({ className: 'custom-leaflet-marker', html: iconHtml, iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -15] });
                L.marker([loc.lat, loc.lng], { icon: customIcon }).addTo(map).bindPopup(`<div class="text-center p-1"><strong>${loc.label} (${loc.code})</strong><br><a href="/pages/search.html?to=${loc.code}" class="btn btn-sm btn-orange mt-2 py-1 px-3" style="font-size:12px; border-radius:20px;">Search here</a></div>`);
            });

            // Populate Datalist for Inputs
            const sourceInput = document.getElementById('mapSource');
            const destInput = document.getElementById('mapDestination');
            const cityList = document.getElementById('mapCityList');
            if (cityList) {
                cityList.innerHTML = '';
                locations.forEach(loc => {
                    const option = document.createElement('option');
                    option.value = loc.label;
                    cityList.appendChild(option);
                });
            }

            // Draw Route Logic
            let currentRoute = null;
            let dynamicMarkers = [];

            const drawRouteBtn = document.getElementById('drawRouteBtn');
            if (drawRouteBtn) {
                drawRouteBtn.onclick = async (e) => {
                    const srcVal = sourceInput.value.trim().toLowerCase();
                    const destVal = destInput.value.trim().toLowerCase();
                    if (!srcVal || !destVal) return alert('Please enter both Source and Destination cities.');
                    if (srcVal === destVal) return alert('Source and Destination cannot be the same.');

                    const btn = e.currentTarget;
                    const originalHtml = btn.innerHTML;
                    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>...';
                    btn.disabled = true;

                    // Geocoding Function to support ANY global city
                    async function getCoords(query) {
                        const local = locations.find(l => l.label.toLowerCase() === query || l.code.toLowerCase() === query);
                        if (local) return local; // Immediate match from predefined ones
                        try {
                            const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`);
                            const data = await res.json();
                            if (data && data.length > 0) {
                                return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon), label: data[0].name.split(',')[0], code: query.substring(0, 3).toUpperCase(), isDynamic: true };
                            }
                        } catch (err) { console.error('Geocoding failed:', err); }
                        return null;
                    }

                    const srcLoc = await getCoords(srcVal);
                    const destLoc = await getCoords(destVal);

                    btn.innerHTML = originalHtml;
                    btn.disabled = false;

                    if (!srcLoc) return alert(`Location not found: ${sourceInput.value}. Try entering a valid city or landmark.`);
                    if (!destLoc) return alert(`Location not found: ${destInput.value}. Try entering a valid city or landmark.`);

                    if (currentRoute) map.removeLayer(currentRoute);
                    dynamicMarkers.forEach(m => map.removeLayer(m));
                    dynamicMarkers = [];

                    // Add marker if it was fetched dynamically (so user can see the new pin)
                    const addDynamicMarker = (loc) => {
                        if (loc.isDynamic) {
                            const iconHtml = `<div style="background:#0ea5e9;color:white;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid white;box-shadow:0 3px 6px rgba(0,0,0,0.3);"><i class="bi bi-geo-alt-fill" style="font-size:14px;"></i></div>`;
                            const customIcon = L.divIcon({ className: 'custom-leaflet-marker', html: iconHtml, iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -15] });
                            const marker = L.marker([loc.lat, loc.lng], { icon: customIcon }).addTo(map).bindPopup(`<div class="text-center p-1"><strong>${loc.label}</strong><br><a href="/pages/search.html?to=${loc.code}" class="btn btn-sm btn-orange mt-2 py-1 px-3" style="font-size:12px; border-radius:20px;">Search here</a></div>`);
                            dynamicMarkers.push(marker);
                        }
                    };

                    addDynamicMarker(srcLoc);
                    addDynamicMarker(destLoc);

                    currentRoute = L.polyline([
                        [srcLoc.lat, srcLoc.lng],
                        [destLoc.lat, destLoc.lng]
                    ], { color: '#f97316', weight: 4, opacity: 0.8, dashArray: '10, 10' }).addTo(map);

                    map.fitBounds(currentRoute.getBounds(), { padding: [50, 50], maxZoom: 6 });
                };
            }
        }, 50);
    }
};

function wireDashboardNavigation() {
    // Fix: Use Event Delegation to prevent memory leaks and duplicate listeners
    const sidebar = document.querySelector('.app-sidebar');
    if (!sidebar || sidebar.dataset.navWired) return;
    
    sidebar.dataset.navWired = 'true';
    sidebar.addEventListener('click', (e) => {
        const button = e.target.closest('[data-section]');
        if (!button) return;
        
        document.querySelectorAll('[data-section]').forEach(item => item.classList.remove('active'));
        button.classList.add('active');
        history.replaceState(null, '', `#${button.dataset.section}`);
        renderSection(button.dataset.section);
    });
}

function hydrateDashboardShell() {
    const user = API.user || {};
    document.querySelectorAll('[data-auth-name]').forEach(el => { el.textContent = user.fullName || 'Traveler'; });
    
    const profileInitial = document.getElementById('profileInitial');
    if (profileInitial) {
        profileInitial.textContent = (user.fullName || 'U').charAt(0).toUpperCase();
    }
    
    document.getElementById('welcomeTitle').textContent = dashboardData.welcome || `Welcome back, ${user.fullName || 'Traveler'}`;
    document.getElementById('membershipBadge').textContent = `${dashboardData.membership || 'normal'} user`;
    document.getElementById('adminShortcut').classList.toggle('hidden', user.role !== 'admin');
}

let knownNotificationIds = new Set();
let notificationPollTimer = null;

function startNotificationPolling() {
    if (notificationPollTimer) clearInterval(notificationPollTimer);
    notificationPollTimer = setInterval(async () => {
        if (!API.token) return;
        try {
            const data = await API.request('/dashboard/me');
            if (!data || !data.notifications) return;
            
            let hasNew = false;
            let latestNew = null;
            
            data.notifications.forEach(n => {
                const uniqueId = n.id || (n.title + n.message);
                if (!knownNotificationIds.has(uniqueId)) {
                    knownNotificationIds.add(uniqueId);
                    hasNew = true;
                    latestNew = n;
                }
            });

            if (hasNew) {
                dashboardData.notifications = data.notifications;
                if (window.updateUnreadBadge) window.updateUnreadBadge();

                if (typeof Swal !== 'undefined' && latestNew) {
                    Swal.fire({ toast: true, position: 'top-end', icon: 'info', title: latestNew.title || 'New Announcement', text: latestNew.message || '', showConfirmButton: false, timer: 6000, timerProgressBar: true });
                }

                if (location.hash === '#notifications') {
                    window.navigateToDashboardSection('notifications');
                }
            }
        } catch (e) {
            // Ignore silent poll errors
        }
    }, 15000);
}

async function initDashboard() {
    if (!requireLogin()) return;

    try {
        dashboardData = normalizeDashboardData(await API.request('/dashboard/me'));
        (dashboardData.notifications || []).forEach(n => knownNotificationIds.add(n.id || (n.title + n.message)));
    } catch (error) {
        dashboardData = fallbackDashboardData(error.message);
    }

    hydrateDashboardShell();
    wireDashboardNavigation();
    const section = location.hash.replace('#', '') || 'overview';
    (document.querySelector(`[data-section="${section}"]`) || document.querySelector('[data-section="overview"]')).click();

    if (window.updateUnreadBadge) window.updateUnreadBadge();
    startNotificationPolling();
}

window.saveProfileSettings = async function() {
    const btn = document.getElementById('saveSettingsBtn');
    if (!btn) return;
    
    const originalText = btn.innerHTML;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Saving...';
    btn.disabled = true;

    const fullName = document.getElementById('settingName').value.trim();
    const phone = document.getElementById('settingPhone').value.trim();

    try {
        await API.request('/user/profile', { method: 'PUT', body: JSON.stringify({ fullName, phone }) });
        const user = API.user;
        user.fullName = fullName;
        user.phone = phone;
        API.setSession({ token: API.token, user });
        hydrateDashboardShell();
        
        if (typeof Swal !== 'undefined') {
            Swal.fire({ icon: 'success', title: 'Saved', text: 'Profile updated successfully!', timer: 2000, showConfirmButton: false });
        }
    } catch (error) {
        if (typeof Swal !== 'undefined') {
            Swal.fire({ icon: 'error', title: 'Error', text: error.message });
        } else {
            alert(error.message);
        }
    } finally {
        btn.innerHTML = originalText;
        btn.disabled = false;
    }
};

window.openManagePassengersModal = function(editIndex = -1) {
    if (typeof Swal === 'undefined') return alert("SweetAlert library is required to manage passengers.");
    const user = API.user || {};
    let passengers = user.savedPassengers || [];
    let editingIndex = -1;

    const renderList = () => {
        if (!passengers.length) return `<p class="text-muted small mb-0">No saved passengers. Add one below to speed up your bookings.</p>`;
        return passengers.map((p, i) => `
            <div class="d-flex justify-content-between align-items-center bg-white p-2 border rounded mb-2 ${editingIndex === i ? 'border-primary shadow-sm' : ''}">
                <div>
                    <strong class="d-block text-dark lh-sm" style="font-size: 0.9rem;">${p.name}</strong>
                    <small class="text-muted">${p.age} yrs, ${p.gender === 'M' ? 'Male' : p.gender === 'F' ? 'Female' : p.gender}</small>
                </div>
                <div>
                    <button class="btn btn-sm btn-outline-primary border-0 me-1" onclick="window.editSavedPassenger(${i})" title="Edit"><i class="bi bi-pencil"></i></button>
                    <button class="btn btn-sm btn-outline-danger border-0" onclick="window.removeSavedPassenger(${i})" title="Delete"><i class="bi bi-trash"></i></button>
                </div>
            </div>
        `).join('');
    };

    window.removeSavedPassenger = (index) => {
        passengers.splice(index, 1);
        editingIndex = -1;
        window.resetPassForm();
        document.getElementById('passengerListContainer').innerHTML = renderList();
    };

    window.editSavedPassenger = (index) => {
        editingIndex = index;
        const p = passengers[index];
        document.getElementById('newPassName').value = p.name;
        document.getElementById('newPassAge').value = p.age;
        document.getElementById('newPassGender').value = p.gender;
        document.getElementById('addPassBtn').innerHTML = '<i class="bi bi-check2-circle me-1"></i> Update Details';
        document.getElementById('addPassBtn').classList.replace('btn-primary', 'btn-success');
        document.getElementById('cancelEditBtn').classList.remove('d-none');
        document.getElementById('formTitle').textContent = 'Edit Passenger Details';
        
        // Re-render list to highlight the active row
        document.getElementById('passengerListContainer').innerHTML = renderList();
    };

    window.addOrUpdatePassenger = () => {
        const name = document.getElementById('newPassName').value.trim();
        const age = document.getElementById('newPassAge').value;
        const gender = document.getElementById('newPassGender').value;
        if (!name || !age) return Swal.showValidationMessage('Name and Age are required');
        
        if (editingIndex > -1) {
            passengers[editingIndex] = { name, age, gender };
        } else {
            passengers.push({ name, age, gender });
        }
        
        window.resetPassForm();
        document.getElementById('passengerListContainer').innerHTML = renderList();
        Swal.resetValidationMessage();
    };

    window.resetPassForm = () => {
        editingIndex = -1;
        document.getElementById('newPassName').value = '';
        document.getElementById('newPassAge').value = '';
        document.getElementById('newPassGender').value = 'M';
        document.getElementById('addPassBtn').innerHTML = '<i class="bi bi-plus-circle me-1"></i> Add to List';
        document.getElementById('addPassBtn').classList.replace('btn-success', 'btn-primary');
        document.getElementById('cancelEditBtn').classList.add('d-none');
        document.getElementById('formTitle').textContent = 'Add New Passenger';
        document.getElementById('passengerListContainer').innerHTML = renderList(); // Remove highlight
    };

    Swal.fire({
        title: '<i class="bi bi-people-fill text-primary me-2"></i>Saved Passengers',
        html: `
            <div class="text-start p-2 bg-light rounded border mb-3" style="max-height: 220px; overflow-y: auto;" id="passengerListContainer">${renderList()}</div>
            <div class="text-start bg-light p-3 rounded border">
                <h6 class="fw-bold mb-3 fs-6" id="formTitle">Add New Passenger</h6>
                <input type="text" id="newPassName" class="form-control form-control-sm mb-2 border" placeholder="Full Name">
                <div class="d-flex gap-2 mb-2">
                    <input type="number" id="newPassAge" class="form-control form-control-sm border" placeholder="Age" min="1" max="120">
                    <select id="newPassGender" class="form-select form-select-sm border"><option value="M">Male</option><option value="F">Female</option></select>
                </div>
                <div class="d-flex gap-2">
                    <button class="btn btn-sm btn-primary flex-grow-1 fw-semibold" id="addPassBtn" onclick="window.addOrUpdatePassenger()"><i class="bi bi-plus-circle me-1"></i> Add to List</button>
                    <button class="btn btn-sm btn-secondary d-none" id="cancelEditBtn" onclick="window.resetPassForm()" title="Cancel Edit"><i class="bi bi-x-lg"></i></button>
                </div>
            </div>
        `,
        showCancelButton: true, confirmButtonText: 'Save Changes', confirmButtonColor: '#f97316',
        didOpen: () => {
            // If opened via clicking a specific passenger's badge, trigger edit mode instantly
            if (typeof editIndex === 'number' && editIndex > -1 && editIndex < passengers.length) {
                window.editSavedPassenger(editIndex);
            }
        },
        preConfirm: async () => {
            try {
                await API.request('/user/profile', { method: 'PUT', body: JSON.stringify({ savedPassengers: passengers }) });
                const u = API.user; 
                u.savedPassengers = passengers; 
                API.setSession({ token: API.token, user: u }); 
                return true;
            } catch (e) { 
                Swal.showValidationMessage(e.message); 
                return false; 
            }
        }
    }).then(result => { 
        if (result.isConfirmed) Swal.fire('Saved!', 'Passenger list has been securely stored.', 'success'); 
    });
};

window.openDashboardAiChat = function() {
    if (window.toggleChatbot) {
        window.toggleChatbot(true);
    } else {
        // Auto-inject chatbot script if it's missing in HTML
        const script = document.createElement('script');
        script.src = '/assets/js/chatbot.js';
        script.onload = () => {
            if (window.toggleChatbot) window.toggleChatbot(true);
        };
        script.onerror = () => alert("Failed to load chatbot.js. Please check your network.");
        document.body.appendChild(script);
    }
};

window.openReminderSettingsModal = function() {
    if (typeof Swal === 'undefined') {
        alert("SweetAlert library is required for this feature.");
        return;
    }

    Swal.fire({
        title: '<i class="bi bi-alarm-fill text-warning me-2"></i>Reminder Settings',
        html: `
            <div class="text-start p-2">
                <div class="form-check form-switch mb-3">
                    <input class="form-check-input" type="checkbox" id="emailReminder" checked>
                    <label class="form-check-label" for="emailReminder">
                        <strong>Email Reminders</strong><br>
                        <small class="text-muted">Get an email 24 hours before your trip.</small>
                    </label>
                </div>
                <div class="form-check form-switch mb-3">
                    <input class="form-check-input" type="checkbox" id="smsReminder" checked>
                    <label class="form-check-label" for="smsReminder">
                        <strong>SMS Alerts</strong><br>
                        <small class="text-muted">Receive an SMS for booking confirmations and delays.</small>
                    </label>
                </div>
                <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" id="pushReminder">
                    <label class="form-check-label" for="pushReminder">
                        <strong>Push Notifications</strong><br>
                        <small class="text-muted">Enable app push notifications for real-time updates.</small>
                    </label>
                </div>
            </div>
        `,
        showCancelButton: true,
        confirmButtonText: 'Save Settings',
        confirmButtonColor: '#f97316',
        preConfirm: () => {
            // Here you would normally save the settings via an API call
            const settings = {
                email: document.getElementById('emailReminder').checked,
                sms: document.getElementById('smsReminder').checked,
                push: document.getElementById('pushReminder').checked,
            };
            console.log('Saving reminder settings:', settings);
            // For demo, we just log it.
            return true;
        }
    }).then((result) => {
        if (result.isConfirmed) {
            Swal.fire('Saved!', 'Your reminder settings have been updated.', 'success');
        }
    });
};

window.openInsuranceInfoModal = function() {
    if (typeof Swal === 'undefined') {
        alert("SweetAlert library is required for this feature.");
        return;
    }

    Swal.fire({
        title: '<i class="bi bi-shield-plus text-success me-2"></i>Travel Insurance',
        html: `
            <div class="text-start p-2">
                <p class="text-muted">Secure your journey with our comprehensive travel insurance plans. We offer coverage for trip cancellations, medical emergencies, lost baggage, and more.</p>
                <p class="small text-muted mt-3">You can add insurance to your booking during the checkout process. It will be suggested automatically for eligible trips.</p>
            </div>
        `,
        icon: 'info',
        confirmButtonText: 'Got it!',
        confirmButtonColor: '#f97316',
    });
};

window.openReviewModal = function(bookingId) {
    if (typeof Swal === 'undefined') {
        alert("SweetAlert library is required for reviews.");
        return;
    }

    Swal.fire({
        title: '<i class="bi bi-star-half text-warning me-2"></i>Rate your trip',
        html: `
            <div class="mb-3 text-start">
                <label class="form-label small fw-bold">Your Rating</label>
                <select id="reviewRating" class="form-select bg-light">
                    <option value="5">⭐⭐⭐⭐⭐ (5/5) - Excellent</option>
                    <option value="4">⭐⭐⭐⭐ (4/5) - Very Good</option>
                    <option value="3">⭐⭐⭐ (3/5) - Good</option>
                    <option value="2">⭐⭐ (2/5) - Fair</option>
                    <option value="1">⭐ (1/5) - Poor</option>
                </select>
            </div>
            <div class="text-start">
                <label class="form-label small fw-bold">Share your experience</label>
                <textarea id="reviewComment" class="form-control bg-light" rows="3" placeholder="How was the journey, service, or stay?"></textarea>
            </div>
        `,
        showCancelButton: true,
        confirmButtonText: 'Submit Review',
        confirmButtonColor: '#f97316',
        preConfirm: async () => {
            const rating = document.getElementById('reviewRating').value;
            const comment = document.getElementById('reviewComment').value.trim();
            try {
                await API.request(`/bookings/${bookingId}/review`, {
                    method: 'POST',
                    body: JSON.stringify({ rating, comment })
                });
                return true;
            } catch (error) {
                Swal.showValidationMessage(error.message || 'Failed to submit review');
                return false;
            }
        }
    }).then((result) => {
        if (result.isConfirmed) {
            Swal.fire('Submitted!', 'Thank you for your feedback.', 'success');
        }
    });
};

window.downloadTicket = function(bookingId) {
    if (!dashboardData || !dashboardData.bookingHistory) return;
    
    const booking = dashboardData.bookingHistory.find(b => String(b.id) === String(bookingId));
    if (!booking) {
        Swal.fire({ icon: 'error', title: 'Not Found', text: 'The requested booking details could not be found.' });
        return;
    }

    const details = booking.details || {};
    const route = details.route || [details.from, details.to].filter(Boolean).join(' &rarr; ') || details.city || details.name || 'Trip details';
    const passengers = details.passengers || [];
    const date = details.departureDate || details.date || 'Flexible Date';
    
    let passengersTable = '';
    if (passengers.length > 0) {
        passengersTable = `
            <table>
                <thead><tr><th>Passenger Name</th><th>Age / Gender</th><th>Seat Number</th></tr></thead>
                <tbody>
                    ${passengers.map(p => `<tr><td><strong>${p.name}</strong></td><td>${p.age}, ${p.gender}</td><td>${p.seat || 'Auto-assigned'}</td></tr>`).join('')}
                </tbody>
            </table>
        `;
    } else {
        passengersTable = `<p style="color: #64748b; font-size: 14px;">No specific passenger details provided for this booking.</p>`;
    }

    const win = window.open('', '_blank');
    win.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>JaldiTrip_Ticket_#${booking.id}</title>
            <style>
                body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; padding: 40px; color: #1e293b; line-height: 1.5; }
                .ticket-box { border: 2px solid #e2e8f0; border-radius: 12px; padding: 40px; max-width: 800px; margin: 0 auto; box-shadow: 0 10px 25px rgba(0,0,0,0.05); }
                .header { display: flex; justify-content: space-between; border-bottom: 2px solid #f1f5f9; padding-bottom: 20px; margin-bottom: 30px; }
                .brand { font-size: 32px; font-weight: 800; color: #1e293b; letter-spacing: -1px; }
                .brand span { color: #f97316; }
                .badge { background: #dcfce7; color: #0f5132; padding: 6px 16px; border-radius: 20px; font-size: 14px; font-weight: 700; text-transform: uppercase; display: inline-block; }
                .route { font-size: 28px; font-weight: 700; margin-bottom: 10px; }
                .meta { display: flex; gap: 40px; margin-bottom: 30px; color: #475569; font-size: 15px; }
                .meta div { display: flex; flex-direction: column; }
                .meta strong { color: #0f172a; margin-top: 4px; }
                table { width: 100%; border-collapse: collapse; margin-top: 10px; }
                th, td { text-align: left; padding: 14px; border-bottom: 1px solid #e2e8f0; }
                th { background: #f8fafc; color: #475569; font-size: 13px; text-transform: uppercase; letter-spacing: 1px; }
                .total { font-size: 20px; font-weight: 700; text-align: right; margin-top: 30px; padding-top: 20px; border-top: 2px solid #f1f5f9; }
                .footer { text-align: center; margin-top: 50px; font-size: 13px; color: #94a3b8; border-top: 1px dashed #e2e8f0; padding-top: 20px; }
                @media print { body { padding: 0; background: white; } .ticket-box { border: none; box-shadow: none; padding: 0; } }
            </style>
        </head>
        <body>
            <div class="ticket-box">
                <div class="header">
                    <div class="brand">Jaldi<span>Trip</span></div>
                    <div style="text-align: right;">
                        <div class="badge">${booking.status || 'Confirmed'}</div>
                        <div style="margin-top: 8px; font-size: 15px; color: #64748b;">Booking ID: <strong>#${booking.id}</strong></div>
                    </div>
                </div>
                <div class="route">${route}</div>
                <div class="meta">
                    <div><span style="font-size:12px;text-transform:uppercase;">Travel Date</span><strong>${date}</strong></div>
                    <div><span style="font-size:12px;text-transform:uppercase;">Provider / Service</span><strong>${details.provider || 'JaldiTrip Services'}</strong></div>
                    <div><span style="font-size:12px;text-transform:uppercase;">Class / Type</span><strong><span style="text-transform:capitalize;">${details.class || booking.bookingType || 'Standard'}</span></strong></div>
                </div>
                <h4 style="margin-bottom: 10px; color: #0f172a;">Passenger Details</h4>
                ${passengersTable}
                <div class="total">Total Amount Paid: <span style="color: #f97316;">${formatMoney(details.total || details.price || 0)}</span></div>
                <div class="footer">Thank you for booking with JaldiTrip. This is a computer-generated e-ticket.<br>Please carry a valid government-issued ID card during your journey.</div>
            </div>
            <script>window.onload = function() { window.print(); }</script>
        </body>
        </html>
    `);
    win.document.close();
};

window.handleAddMoney = function() {
    Swal.fire({
        title: 'Add Money to Wallet',
        input: 'number',
        inputLabel: 'Enter amount to add (INR)',
        inputValue: 1000,
        inputAttributes: { min: 100, step: 100 },
        showCancelButton: true,
        confirmButtonText: 'Proceed to Pay',
        confirmButtonColor: '#f97316',
        preConfirm: (amount) => {
            if (!amount || Number(amount) <= 0) {
                Swal.showValidationMessage('Please enter a valid positive amount.');
                return false;
            }
            return Number(amount);
        }
    }).then(result => {
        if (result.isConfirmed) {
            window.location.href = `/pages/wallet-payment.html?amount=${result.value}`;
        }
    });
};

window.cancelBooking = async function(bookingId) {
    if (typeof Swal === 'undefined') {
        if (!confirm('Are you sure you want to cancel this booking?')) return;
        try {
            await API.request(`/bookings/${bookingId}/cancel`, { method: 'POST' });
            alert('Cancellation request submitted successfully.');
            window.location.reload();
        } catch (error) {
            alert(error.message);
        }
        return;
    }

    Swal.fire({
        title: 'Cancel Booking?',
        text: 'Are you sure you want to request cancellation for this booking?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#dc2626',
        cancelButtonColor: '#6b7280',
        confirmButtonText: 'Yes, cancel it'
    }).then(async (result) => {
        if (result.isConfirmed) {
            try {
                await API.request(`/bookings/${bookingId}/cancel`, { method: 'POST' });
                Swal.fire(
                    'Cancelled!',
                    'Your cancellation request has been submitted.',
                    'success'
                ).then(() => {
                    window.location.reload();
                });
            } catch (error) {
                Swal.fire('Error', error.message, 'error');
            }
        }
    });
};

window.checkRefund = async function(bookingId) {
    try {
        const res = await API.request(`/bookings/${bookingId}/refund`);
        if (res.status === 'no_refund') {
            Swal.fire({
                icon: 'info',
                title: 'No Refund Active',
                text: 'This booking does not have any active refund requests. If you want to cancel, please click the Cancel button.'
            });
        } else {
            const statusLabels = {
                requested: 'Requested 🕒',
                processing: 'Processing ⚙️',
                approved: 'Approved ✅',
                rejected: 'Rejected ❌',
                paid: 'Paid 💰'
            };
            Swal.fire({
                title: 'Refund Status',
                html: `
                    <div class="text-start p-2">
                        <p class="mb-2"><strong>Booking ID:</strong> #${bookingId}</p>
                        <p class="mb-2"><strong>Status:</strong> <span class="badge bg-warning text-dark text-capitalize">${statusLabels[res.status] || res.status}</span></p>
                        <p class="mb-2"><strong>Refund Amount:</strong> ${formatMoney(res.amount)}</p>
                        <p class="mb-2"><strong>Request Date:</strong> ${new Date(res.createdAt).toLocaleString()}</p>
                        <p class="mb-0"><strong>Reason:</strong> ${res.reason || 'N/A'}</p>
                    </div>
                `,
                icon: 'info',
                confirmButtonColor: '#f97316'
            });
        }
    } catch (e) {
        Swal.fire({
            icon: 'error',
            title: 'Failed to fetch refund status',
            text: e.message
        });
    }
};

window.promptRefundCheck = function(bookingId) {
    return window.checkRefund(bookingId);
};

window.openRewardsModal = function() {
    if (typeof Swal === 'undefined') return alert('SweetAlert library is required for this feature.');
    Swal.fire({
        title: '<i class="bi bi-award-fill text-danger me-2"></i>Your Rewards',
        html: `
            <div class="text-start p-2">
                <p class="mb-3 text-muted">You have <strong>${dashboardData.rewards.points}</strong> loyalty points available.</p>
                <ul class="list-unstyled small text-secondary lh-lg">
                    <li><i class="bi bi-check2-circle text-success me-2"></i>Redeem points for coupon codes</li>
                    <li><i class="bi bi-check2-circle text-success me-2"></i>Earn 10 points per ₹100 spent on bookings</li>
                    <li><i class="bi bi-check2-circle text-success me-2"></i>Premium members earn 2x points</li>
                </ul>
                <div class="mt-3 text-center">
                    <button class="btn btn-orange btn-sm rounded-pill" onclick="Swal.close(); window.openAllCouponsModal()">Redeem Now</button>
                </div>
            </div>
        `,
        confirmButtonText: 'Close',
        confirmButtonColor: '#f97316'
    });
};

window.openAllCouponsModal = function() {
    if (typeof Swal === 'undefined') return alert('SweetAlert library is required for this feature.');
    
    let coupons = [];
    if (dashboardData && dashboardData.offers && dashboardData.offers.length > 0) {
        coupons = dashboardData.offers.map(o => {
            const discountText = o.discount_type === 'percent' ? `${o.discount_value}% off` : `Flat ₹${o.discount_value} off`;
            const audience = o.target_role === 'premium' ? 'Premium only' : (o.target_role === 'normal' ? 'Standard users' : 'All users');
            return { code: o.code, description: `${o.title} - ${discountText}`, availableTo: audience };
        });
    } else {
        coupons = [
            { code: 'JALDI30', description: '₹300 off on flights above ₹3000', availableTo: 'All users' },
            { code: 'TRIP2000', description: '₹2000 off on packages above ₹15000', availableTo: 'All users' },
            { code: 'STAYPREMIUM', description: '20% off on 5-star hotels', availableTo: 'Premium only' }
        ];
    }

    Swal.fire({
        title: '<i class="bi bi-ticket-perforated-fill text-primary me-2"></i>Available Coupons',
        html: `
            <div class="text-start p-2">
                ${coupons.map(c => `
                    <div class="p-3 mb-2 bg-light rounded border">
                        <strong>${c.code}</strong>
                        <p class="mb-1 text-secondary small">${c.description}</p>
                        <span class="badge bg-white text-dark border">${c.availableTo}</span>
                        <button type="button" class="btn btn-sm btn-outline-dark mt-2" onclick="navigator.clipboard.writeText('${c.code}'); Swal.showValidationMessage('Copied ${c.code}!')">Copy Code</button>
                    </div>
                `).join('')}
            </div>
        `,
        confirmButtonText: 'Done',
        confirmButtonColor: '#f97316'
    });
};

window.openMyTicketsModal = function() {
    if (typeof Swal === 'undefined') return alert("SweetAlert library is required.");
    const tickets = dashboardData.supportTickets || [];
    
    const ticketsHtml = tickets.length > 0 ? tickets.map(t => {
        const statusColors = { open: 'bg-warning text-dark', in_progress: 'bg-info text-dark', resolved: 'bg-success text-white', closed: 'bg-secondary text-white' };
        const statusBadge = `<span class="badge ${statusColors[t.status] || 'bg-light text-dark'} text-capitalize">${(t.status || 'open').replace('_', ' ')}</span>`;
        
        return `
            <div class="text-start p-3 mb-3 bg-white rounded border shadow-sm">
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <strong class="text-dark">#${t.id} - ${safeText(t.subject)}</strong>
                    ${statusBadge}
                </div>
                <p class="text-secondary small mb-2">${safeText(t.message)}</p>
                <div class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top">
                    <small class="text-muted"><i class="bi bi-clock me-1"></i>${new Date(t.created_at).toLocaleString('en-IN')}</small>
                    <span class="badge bg-light text-dark border text-capitalize">Priority: ${t.priority || 'normal'}</span>
                </div>
            </div>
        `;
    }).join('') : '<div class="p-4 text-center text-muted">You have not raised any support tickets yet.</div>';

    Swal.fire({
        title: '<i class="bi bi-ticket-detailed text-info me-2"></i>My Support Tickets',
        html: `<div class="p-2" style="max-height: 400px; overflow-y: auto; background: #f8fafc;">${ticketsHtml}</div>`,
        width: '600px',
        confirmButtonText: 'Close',
        confirmButtonColor: '#f97316'
    });
};

window.openCreateTicketModal = function(isPriority = false) {
    Swal.fire({
        title: '<i class="bi bi-headset text-primary me-2"></i>Create Support Ticket',
        html: `
            <div class="mb-3 text-start">
                <label class="form-label small fw-bold">Subject</label>
                <input id="ticketSubject" class="form-control bg-light" placeholder="e.g. Booking failed but money deducted" value="${isPriority ? 'Priority Support Request: ' : ''}">
            </div>
            <div class="mb-3 text-start">
                <label class="form-label small fw-bold">Priority</label>
                <select id="ticketPriority" class="form-select bg-light">
                    <option value="urgent" ${isPriority ? 'selected' : ''}>Urgent (Premium)</option>
                    <option value="high">High</option>
                    <option value="normal" ${!isPriority ? 'selected' : ''}>Normal</option>
                </select>
            </div>
            <div class="text-start">
                <label class="form-label small fw-bold">Describe your issue</label>
                <textarea id="ticketMessage" class="form-control bg-light" rows="4" placeholder="Please provide details..."></textarea>
            </div>
        `,
        showCancelButton: true,
        confirmButtonText: 'Submit Ticket',
        confirmButtonColor: '#f97316',
        preConfirm: async () => {
            const subject = document.getElementById('ticketSubject').value.trim();
            const priority = document.getElementById('ticketPriority').value;
            const message = document.getElementById('ticketMessage').value.trim();
            if (!subject || !message) {
                Swal.showValidationMessage('Subject and message are required');
                return false;
            }
            try {
                await API.request('/dashboard/tickets', {
                    method: 'POST',
                    body: JSON.stringify({ subject, priority, message })
                });
                return true;
            } catch (error) {
                Swal.showValidationMessage(error.message || 'Failed to submit ticket');
                return false;
            }
        }
    }).then((result) => {
        if (result.isConfirmed) {
            Swal.fire('Submitted!', 'Your support ticket has been created. Our team will contact you shortly.', 'success').then(() => {
                initDashboard(); // Reload data to show the new ticket instantly in "My Tickets"
            });
        }
    });
};

window.openPlatformReviewModal = function() {
    if (typeof Swal === 'undefined') return alert("SweetAlert library is required for this feature.");
    Swal.fire({
        title: '<i class="bi bi-star-fill text-warning me-2"></i>Platform Feedback',
        html: `
            <div class="text-start p-2">
                <label class="form-label small fw-bold">Rate your overall JaldiTrip experience</label>
                <select id="platformRating" class="form-select bg-light mb-3">
                    <option value="5">⭐⭐⭐⭐⭐ - Outstanding</option>
                    <option value="4">⭐⭐⭐⭐ - Very Good</option>
                    <option value="3">⭐⭐⭐ - Good</option>
                    <option value="2">⭐⭐ - Needs Improvement</option>
                    <option value="1">⭐ - Poor</option>
                </select>
                <label class="form-label small fw-bold">Feedback / Suggestions</label>
                <textarea id="platformFeedback" class="form-control bg-light" rows="3" placeholder="Tell us what you love or what we can improve..."></textarea>
            </div>
        `,
        showCancelButton: true,
        confirmButtonText: 'Submit Feedback',
        confirmButtonColor: '#f97316',
        preConfirm: () => {
            return new Promise(resolve => setTimeout(resolve, 600)); // Simulating API call
        }
    }).then((result) => {
        if (result.isConfirmed) {
            Swal.fire('Thank you!', 'Your feedback helps us improve our platform.', 'success');
        }
    });
};

window.openPhotoUploadModal = function() {
    if (typeof Swal === 'undefined') return alert("SweetAlert library is required for this feature.");
    const completedBookings = dashboardData?.bookingHistory?.filter(b => b.status && b.status.toLowerCase() === 'completed') || [];
    const bookingOptions = completedBookings.length > 0 
        ? completedBookings.map(b => `<option value="${b.id}">${b.details?.name || b.details?.provider || 'Booking #' + b.id}</option>`).join('')
        : '<option value="general" disabled>No completed trips yet</option>';

    Swal.fire({
        title: '<i class="bi bi-images text-info me-2"></i>Upload Stay Photos',
        html: `
            <div class="text-start p-2">
                <label class="form-label small fw-bold">Select Recent Trip</label>
                <select id="photoBookingSelect" class="form-select bg-light mb-3">
                    <option value="none">General Travel Gallery</option>
                    ${bookingOptions}
                </select>
                <label class="form-label small fw-bold">Choose Photos</label>
                <input type="file" id="photoFiles" class="form-control bg-light" accept="image/*" multiple>
                <p class="small text-muted mt-2">Select multiple photos. Max size 5MB each.</p>
            </div>
        `,
        showCancelButton: true,
        confirmButtonText: 'Upload Photos',
        confirmButtonColor: '#f97316',
        preConfirm: () => {
            const files = document.getElementById('photoFiles').files;
            if (files.length === 0) {
                Swal.showValidationMessage('Please select at least one photo.');
                return false;
            }
            return new Promise(resolve => setTimeout(resolve, 800)); // Simulating API upload
        }
    }).then((result) => {
        if (result.isConfirmed) Swal.fire('Uploaded!', 'Your photos have been submitted for review.', 'success');
    });
};

window.openTravelBlogModal = function() {
    if (typeof Swal === 'undefined') return alert("SweetAlert library is required for this feature.");
    Swal.fire({
        title: '<i class="bi bi-journal-richtext text-primary me-2"></i>Write a Travel Blog',
        html: `
            <div class="text-start p-2">
                <div class="mb-3"><label class="form-label small fw-bold">Story Title</label><input id="blogTitle" class="form-control bg-light" placeholder="e.g. My Weekend Gateway in Goa"></div>
                <div class="mb-3"><label class="form-label small fw-bold">Destination</label><input id="blogDest" class="form-control bg-light" placeholder="e.g. Goa, India"></div>
                <div><label class="form-label small fw-bold">Your Story</label><textarea id="blogContent" class="form-control bg-light" rows="6" placeholder="Share your travel experience, hidden gems, and tips..."></textarea></div>
            </div>
        `,
        width: '600px',
        showCancelButton: true,
        confirmButtonText: 'Publish Draft',
        confirmButtonColor: '#f97316',
        preConfirm: () => {
            const title = document.getElementById('blogTitle').value.trim();
            const content = document.getElementById('blogContent').value.trim();
            if (!title || !content) {
                Swal.showValidationMessage('Title and story content are required.');
                return false;
            }
            return new Promise(resolve => setTimeout(resolve, 600)); // Simulating API save
        }
    }).then((result) => {
        if (result.isConfirmed) Swal.fire('Published!', 'Your travel story has been submitted and is pending approval.', 'success');
    });
};

window.openPremiumUpgradeModal = function() {
    if (typeof Swal === 'undefined') return alert("SweetAlert library is required.");
    const isPremium = dashboardData?.membership === 'premium';
    
    if (isPremium) {
        Swal.fire({
            title: '<i class="bi bi-gem text-primary me-2"></i>Premium Status',
            html: `
                <div class="p-3 text-start bg-light rounded border">
                    <p class="mb-2"><strong>Status:</strong> <span class="badge bg-success">Active</span></p>
                    <p class="mb-2"><strong>Plan:</strong> JaldiTrip Pro (Annual)</p>
                    <p class="mb-0 text-muted small">Your premium membership is active. You have access to all exclusive perks and tools.</p>
                </div>
            `,
            confirmButtonText: 'Great!',
            confirmButtonColor: '#f97316'
        });
        return;
    }

    const currentBalance = dashboardData?.wallet?.balance || 0;

    Swal.fire({
        title: '<i class="bi bi-gem text-primary me-2"></i>Upgrade to Premium',
        html: `
            <div class="text-start p-2">
                <p class="text-muted">Unlock the ultimate travel experience with JaldiTrip Pro.</p>
                <ul class="list-unstyled mt-3 lh-lg">
                    <li><i class="bi bi-check-circle-fill text-success me-2"></i> Zero convenience fees on bookings</li>
                    <li><i class="bi bi-check-circle-fill text-success me-2"></i> 24/7 Priority Support access</li>
                    <li><i class="bi bi-check-circle-fill text-success me-2"></i> Exclusive high-value discount coupons</li>
                    <li><i class="bi bi-check-circle-fill text-success me-2"></i> 30 mins early access to flash sales</li>
                </ul>
                <div class="mt-4 p-3 bg-light rounded text-center border border-primary-subtle">
                    <h4 class="fw-bold text-dark mb-0">₹999 <span class="fs-6 text-muted fw-normal">/ year</span></h4>
                </div>

                <h6 class="mt-4 fw-bold mb-3">Select Payment Method</h6>
                <div class="d-flex flex-column gap-2" id="premiumPaymentMethods">
                    <label class="form-check border rounded p-3 bg-white d-flex align-items-center gap-3" style="cursor: pointer;">
                        <input class="form-check-input mt-0" type="radio" name="premiumPayment" value="Wallet" ${currentBalance >= 999 ? 'checked' : 'disabled'}>
                        <div class="flex-grow-1">
                            <span class="d-block fw-bold"><i class="bi bi-wallet-fill text-warning me-2"></i>JaldiTrip Wallet</span>
                            <small class="text-muted">Available Balance: ${formatMoney(currentBalance)}</small>
                            ${currentBalance < 999 ? '<br><small class="text-danger">Insufficient balance</small>' : ''}
                        </div>
                    </label>
                    <label class="form-check border rounded p-3 bg-white d-flex align-items-center gap-3" style="cursor: pointer;">
                        <input class="form-check-input mt-0" type="radio" name="premiumPayment" value="UPI" ${currentBalance < 999 ? 'checked' : ''}>
                        <div class="flex-grow-1">
                            <span class="d-block fw-bold"><i class="bi bi-phone-fill text-info me-2"></i>UPI / Google Pay</span>
                        </div>
                    </label>
                    <label class="form-check border rounded p-3 bg-white d-flex align-items-center gap-3" style="cursor: pointer;">
                        <input class="form-check-input mt-0" type="radio" name="premiumPayment" value="Card">
                        <div class="flex-grow-1">
                            <span class="d-block fw-bold"><i class="bi bi-credit-card-fill text-primary me-2"></i>Credit / Debit Card</span>
                        </div>
                    </label>
                </div>
            </div>
        `,
        showCancelButton: true,
        confirmButtonText: 'Pay & Upgrade',
        confirmButtonColor: '#f97316',
        showLoaderOnConfirm: true,
        preConfirm: async () => {
            const selectedMethod = document.querySelector('input[name="premiumPayment"]:checked').value;
            if (selectedMethod !== 'Wallet') {
                // For UPI/Card, redirect to the dedicated payment page
                window.location.href = `/pages/wallet-payment.html?amount=999&purpose=premium&method=${selectedMethod}`;
                return new Promise(() => {}); // Prevents Swal from closing while redirecting
            }

            // For Wallet, process directly
            try {
                // Call the backend API to process payment and upgrade
                const response = await API.request('/user/premium/upgrade', { 
                    method: 'POST',
                    body: JSON.stringify({ paymentMethod: selectedMethod })
                });
                return response;
            } catch (error) {
                Swal.showValidationMessage(error.message || 'Payment failed.');
                return false;
            }
        }
    }).then((result) => {
        // This block will only be reached for successful wallet payments
        if (result.isConfirmed) {
            Swal.fire('Upgraded!', `Payment via Wallet successful! Welcome to JaldiTrip Premium.`, 'success').then(() => {
                // Reload dashboard data to reflect new premium status and updated wallet balance
                initDashboard();
                if (typeof confetti === 'function') confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 }});
            });
        }
    });
};

window.openEarlyAccessDeals = function() {
    if (typeof Swal === 'undefined') return alert("SweetAlert library is required.");
    if (dashboardData?.membership !== 'premium') {
        return Swal.fire({ title: '<i class="bi bi-lock-fill text-warning me-2"></i>Premium Feature', text: 'Early Access Deals are exclusively available to Premium members.', showCancelButton: true, confirmButtonText: 'Upgrade Now', confirmButtonColor: '#f97316' }).then((res) => { if (res.isConfirmed) window.openPremiumUpgradeModal(); });
    }
    Swal.fire({
        title: '<i class="bi bi-lightning-charge-fill text-warning me-2"></i>Early Access Deals',
        html: `
            <div class="text-start p-2">
                <div class="p-3 mb-3 bg-light rounded border border-warning-subtle shadow-sm">
                    <h6 class="fw-bold text-dark"><i class="bi bi-airplane text-primary me-2"></i>Flash Sale: Maldives Flights</h6>
                    <p class="small text-muted mb-2">Book before it opens to regular users at 6 PM.</p>
                    <a href="/pages/search.html?type=flights&to=MLE" class="btn btn-sm btn-outline-primary rounded-pill">Book Now</a>
                </div>
                <div class="p-3 bg-light rounded border border-warning-subtle shadow-sm">
                    <h6 class="fw-bold text-dark"><i class="bi bi-building text-success me-2"></i>Taj Hotels Weekend Getaway</h6>
                    <p class="small text-muted mb-2">Exclusive 40% off on all Taj properties.</p>
                    <a href="/pages/search.html?type=hotels" class="btn btn-sm btn-outline-success rounded-pill">Find Stays</a>
                </div>
            </div>
        `,
        confirmButtonText: 'Close',
        confirmButtonColor: '#6b7280'
    });
};

window.openExclusiveDiscounts = function() {
    if (typeof Swal === 'undefined') return alert("SweetAlert library is required.");
    if (dashboardData?.membership !== 'premium') {
        return Swal.fire({ title: '<i class="bi bi-lock-fill text-warning me-2"></i>Premium Feature', text: 'Exclusive Discounts and Coupons are for Premium members only.', showCancelButton: true, confirmButtonText: 'Upgrade Now', confirmButtonColor: '#f97316' }).then((res) => { if (res.isConfirmed) window.openPremiumUpgradeModal(); });
    }
    Swal.fire({
        title: '<i class="bi bi-percent text-success me-2"></i>Premium Coupons',
        html: `<div class="text-start p-2"><div class="d-flex justify-content-between align-items-center p-3 mb-3 bg-light rounded border shadow-sm"><div><strong class="d-block text-dark">JALDIPRO</strong><small class="text-muted">Flat ₹1000 off on flights</small></div><button class="btn btn-sm btn-outline-dark" onclick="navigator.clipboard.writeText('JALDIPRO'); Swal.showValidationMessage('Copied!');">Copy</button></div><div class="d-flex justify-content-between align-items-center p-3 bg-light rounded border shadow-sm"><div><strong class="d-block text-dark">STAYPREMIUM</strong><small class="text-muted">20% off on 5-Star Hotels</small></div><button class="btn btn-sm btn-outline-dark" onclick="navigator.clipboard.writeText('STAYPREMIUM'); Swal.showValidationMessage('Copied!');">Copy</button></div></div>`,
        confirmButtonText: 'Done',
        confirmButtonColor: '#f97316'
    });
};

document.getElementById('logoutBtn')?.addEventListener('click', () => {
    if (notificationPollTimer) clearInterval(notificationPollTimer);
    API.clearSession();
    window.location.href = '/';
});

document.addEventListener('DOMContentLoaded', () => {
    initDashboard().catch(error => {
        dashboardData = fallbackDashboardData(error.message);
        hydrateDashboardShell();
        wireDashboardNavigation();
        renderSection('overview');
    });
});
