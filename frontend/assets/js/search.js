const params = new URLSearchParams(window.location.search);
let activeType = params.get('type') || 'flights';
let selectedResult = null;
let selectedSeats = [];
let seatFeeAmount = 0;
let walletBalance = 0;
let useWallet = false;
let appliedCoupon = null;
let currentPage = 1;
const resultsPerPage = 5;
let savedPassengersList = [];

const moduleHints = {
    flights: 'Flight module: one way, round trip, multi-city, filters, seat class, fare breakdown, passenger details and payment.',
    trains: 'Train module: train search, seat availability, PNR status, boarding station and fare details.',
    buses: 'Bus module: bus search, visual seat map, boarding points and AC/sleeper/price filters.',
    hotels: 'Hotel module: hotel search, rooms, amenities, reviews, images and booking.',
    packages: 'Package module: destination-wise holidays with duration filters and AI itinerary suggestions.'
};

let lastSearchResults = [];

function updateAiChatHistory(role, text) {
    const history = document.getElementById('aiChatHistory');
    if (!history) return;

    const bubble = document.createElement('div');
    bubble.className = `ai-chat-bubble ${role === 'user' ? 'user' : 'assistant'}`;
    bubble.innerHTML = `
        <div class="ai-chat-label">${role === 'user' ? 'You' : 'Jaldi AI'}</div>
        <div>${String(text).replace(/\n/g, '<br>')}</div>
    `;

    history.appendChild(bubble);
    history.scrollTop = history.scrollHeight;
}

function renderAiDetailPanel(title, content) {
    const panel = document.getElementById('aiDetailPanel');
    if (!panel) return;

    panel.classList.remove('d-none');
    panel.innerHTML = `
        <div class="d-flex align-items-center justify-content-between mb-3">
            <div>
                <h5 class="mb-0">${title}</h5>
                <div class="small text-muted">AI highlights and package insights.</div>
            </div>
            <span class="badge bg-warning text-dark">AI Brief</span>
        </div>
        <div class="small text-muted">${String(content).replace(/\n/g, '<br>')}</div>
    `;
}

async function queryAiAssistant(message, context = null) {
    const status = document.getElementById('aiStatus');
    if (status) {
        status.textContent = 'Getting AI insights...';
    }
    updateAiChatHistory('user', message);

    try {
        const payload = await API.request('/search/ai/chat', {
            method: 'POST',
            body: JSON.stringify({ message, context })
        });

        const reply = payload.reply || 'The assistant is ready, but it did not return a response.';
        updateAiChatHistory('assistant', reply);
        renderAiDetailPanel('AI Travel Assistant', reply);
        if (status) {
            status.textContent = payload.source === 'groq' ? 'Powered by Groq AI' : 'AI assistant active';
        }

        return reply;
    } catch (error) {
        if (status) {
            status.textContent = 'AI assistant unavailable. Please try again later.';
        }
        updateAiChatHistory('assistant', 'Sorry, I could not reach the AI service right now.');
        throw error;
    }
}

function prepareAiDetailButton(item) {
    if (activeType !== 'packages') return '';
    return `
        <button class="btn btn-sm btn-outline-secondary w-100 ai-detail-button mt-3" data-id="${item.id}">AI Travel Brief</button>
    `;
}

function setAiDetailButtonListeners() {
    document.querySelectorAll('.ai-detail-button').forEach(button => {
        button.addEventListener('click', async () => {
            const id = button.dataset.id;
            const item = lastSearchResults.find(result => String(result.id) === String(id));
            if (!item) return;

            const prompt = `Create a concise travel brief for this package. Highlight why it is a smart booking, the best traveler profile, and top local tips for this destination.`;
            await queryAiAssistant(prompt, item).catch(() => {});
        });
    });
}

function setActiveTab() {
    document.querySelectorAll('[data-type]').forEach(button => {
        button.classList.toggle('active', button.dataset.type === activeType);
    });
    
    const returnCol = document.getElementById('returnCol');
    if (returnCol) {
        returnCol.style.display = ['flights', 'buses', 'trains', 'hotels'].includes(activeType) ? 'block' : 'none';
    }

    // Dynamic UI adjustments for Hotels
    const toContainer = document.getElementById('to')?.closest('div[class*="col-"]');
    const fromLabel = document.querySelector('label[for="from"]');
    const toLabel = document.querySelector('label[for="to"]');
    const dateLabel = document.querySelector('label[for="date"]');
    const returnDateLabel = document.querySelector('label[for="returnDate"]');
    const travelersLabel = document.querySelector('label[for="travelers"]');
    const trainClassCol = document.getElementById('trainClass')?.closest('div[class*="col-"]');
    const themeCol = document.getElementById('theme')?.closest('div[class*="col-"]');

    if (trainClassCol) {
        trainClassCol.style.display = activeType === 'trains' ? 'block' : 'none';
    }
    
    if (themeCol) {
        themeCol.style.display = activeType === 'packages' ? 'block' : 'none';
    }

    if (activeType === 'hotels') {
        if (toContainer) toContainer.style.display = 'none';
        if (fromLabel) fromLabel.innerHTML = 'Choose City';
        if (dateLabel) dateLabel.innerHTML = 'Check-in';
        if (returnDateLabel) returnDateLabel.innerHTML = 'Check-out';
        if (travelersLabel) travelersLabel.innerHTML = 'Rooms/Guests';
    } else if (activeType === 'packages') {
        if (toContainer) toContainer.style.display = 'none';
        if (fromLabel) fromLabel.innerHTML = 'Destination';
        if (dateLabel) dateLabel.innerHTML = 'Travel Date';
        if (returnDateLabel) returnDateLabel.innerHTML = 'Return Date';
        if (travelersLabel) travelersLabel.innerHTML = 'Travelers';
    } else if (activeType === 'flights') {
        if (toContainer) toContainer.style.display = 'block';
        if (fromLabel) fromLabel.innerHTML = 'From City';
        if (toLabel) toLabel.innerHTML = 'To City';
        if (dateLabel) dateLabel.innerHTML = 'Date of Travel';
        if (returnDateLabel) returnDateLabel.innerHTML = 'Return Date <small class="text-muted">(Optional)</small>';
        if (travelersLabel) travelersLabel.innerHTML = 'Travelers';
    } else if (activeType === 'trains') {
        if (toContainer) toContainer.style.display = 'block';
        if (fromLabel) fromLabel.innerHTML = 'Source Station';
        if (toLabel) toLabel.innerHTML = 'Destination';
        if (dateLabel) dateLabel.innerHTML = 'Date';
        if (returnDateLabel) returnDateLabel.innerHTML = 'Return Date <small class="text-muted">(Optional)</small>';
        if (travelersLabel) travelersLabel.innerHTML = 'Passengers';
    } else if (activeType === 'buses') {
        if (toContainer) toContainer.style.display = 'block';
        if (fromLabel) fromLabel.innerHTML = 'From City';
        if (toLabel) toLabel.innerHTML = 'To City';
        if (dateLabel) dateLabel.innerHTML = 'Date of Travel';
        if (returnDateLabel) returnDateLabel.innerHTML = 'Return Date <small class="text-muted">(Optional)</small>';
        if (travelersLabel) travelersLabel.innerHTML = 'Passengers';
    } else {
        if (toContainer) toContainer.style.display = 'block';
        if (fromLabel) fromLabel.innerHTML = 'From';
        if (toLabel) toLabel.innerHTML = 'To';
        if (dateLabel) dateLabel.innerHTML = 'Departure';
        if (returnDateLabel) returnDateLabel.innerHTML = 'Return';
        if (travelersLabel) travelersLabel.innerHTML = 'Travelers';
    }

    document.getElementById('moduleHint').textContent = moduleHints[activeType];
}

function fareBreakdown(item) {
    const travelersCount = parseInt(document.getElementById('travelers')?.value) || 1;
    const base = item.price * travelersCount;
    const tax = Math.round(item.price * 0.05) * travelersCount;
    const isPremium = API.user?.membership === 'premium';
    const fee = isPremium ? 0 : (99 * travelersCount);

    let couponDiscount = 0;
    if (appliedCoupon) {
        if (appliedCoupon.code === 'JALDIPRO' && isPremium) {
            couponDiscount = Math.min(base, 1000); // Discount cannot be more than base fare
        } else if (appliedCoupon.code === 'STAYPREMIUM' && isPremium && activeType === 'hotels') {
            couponDiscount = base * 0.20;
        } else if (appliedCoupon.type === 'percent') {
            couponDiscount = (base * appliedCoupon.value) / 100;
        } else if (appliedCoupon.type === 'flat') {
            couponDiscount = Math.min(base, appliedCoupon.value);
        }
    }

    const grossTotal = base + tax + fee + seatFeeAmount - couponDiscount;
    let total = grossTotal;
    
    let walletDeduction = 0;
    if (useWallet && walletBalance > 0) {
        walletDeduction = Math.min(walletBalance, total);
        total -= walletDeduction;
    }
    
    return { base, tax, fee, seat: seatFeeAmount, walletDeduction, couponDiscount, grossTotal, total };
}

function renderFare(item) {
    const fare = fareBreakdown(item);
    const isPremium = API.user?.membership === 'premium';
    
    let walletHtml = '';
    if (walletBalance > 0) {
        walletHtml = `
            <div class="form-check my-2 border rounded p-2 bg-light d-flex align-items-center gap-2">
                <input class="form-check-input m-0 ms-1" type="checkbox" id="useWalletCheck" ${useWallet ? 'checked' : ''}>
                <label class="form-check-label small fw-bold flex-grow-1" for="useWalletCheck" style="cursor:pointer;">
                    Use Wallet (<span class="text-success">${formatMoney(walletBalance)}</span>)
                </label>
            </div>
        `;
        if (fare.walletDeduction > 0) {
            walletHtml += `<div class="d-flex justify-content-between text-success mb-1"><span>Wallet Applied</span><strong>-${formatMoney(fare.walletDeduction)}</strong></div>`;
        }
    }
    
    let feeHtml = `<div class="d-flex justify-content-between mb-2"><span>Convenience Fee</span><strong>${formatMoney(fare.fee)}</strong></div>`;
    if (isPremium && fare.fee === 0) {
        feeHtml = `<div class="d-flex justify-content-between text-success mb-2"><span>Convenience Fee</span><strong>Waived <i class="bi bi-gem"></i></strong></div>`;
    }

    let couponMessageText = '';
    if (appliedCoupon) {
        const cType = String(appliedCoupon.type).toLowerCase();
        const discountText = cType === 'percent' ? `${appliedCoupon.value}% off` : `Flat ₹${appliedCoupon.value} off`;
        couponMessageText = `<span class="text-success">${appliedCoupon.code} applied! ${discountText}.</span>`;
    }

    let couponHtml = `
        <div class="input-group input-group-sm my-2">
            <input type="text" class="form-control" placeholder="Coupon Code" id="couponCodeInput" value="${appliedCoupon ? appliedCoupon.code : ''}">
            <button class="btn btn-outline-secondary" type="button" id="applyCouponBtn">${appliedCoupon ? 'Remove' : 'Apply'}</button>
        </div>
        <div id="couponMessage" class="small mb-2 fw-medium">${couponMessageText}</div>
    `;

    if (window.activeOffers && window.activeOffers.length > 0 && !appliedCoupon) {
        const offersList = window.activeOffers.map(o => {
            const discountText = o.discount_type === 'percent' ? `${o.discount_value}% OFF` : `₹${o.discount_value} OFF`;
            return `
                <div class="d-flex justify-content-between align-items-center border rounded p-2 mb-2 bg-white">
                    <div>
                        <div class="fw-bold text-orange">${o.code}</div>
                        <div class="small text-muted" style="font-size: 0.75rem;">${o.title} - ${discountText}</div>
                    </div>
                    <button type="button" class="btn btn-sm btn-outline-primary py-0 px-2 apply-suggested-coupon" data-code="${o.code}">Apply</button>
                </div>
            `;
        }).join('');
        couponHtml += `<div class="mt-2"><div class="small fw-bold mb-1">Available Offers:</div>${offersList}</div>`;
    }

    if (fare.couponDiscount > 0) {
        couponHtml += `<div class="d-flex justify-content-between text-success mb-1"><span>Coupon Discount</span><strong>-${formatMoney(fare.couponDiscount)}</strong></div>`;
    }

    document.getElementById('farePanel').innerHTML = `
        <style>
            .fare-scroll-container::-webkit-scrollbar { display: none; }
        </style>
        <div class="fare-scroll-container" style="max-height: 220px; overflow-y: auto; overflow-x: hidden; padding-right: 4px; scrollbar-width: none;">
            <div class="d-flex justify-content-between"><span>Base fare</span><strong>${formatMoney(fare.base)}</strong></div>
            ${fare.seat > 0 ? `<div class="d-flex justify-content-between text-orange"><span>Seat selection</span><strong>${formatMoney(fare.seat)}</strong></div>` : ''}
            <div class="d-flex justify-content-between"><span>Tax</span><strong>${formatMoney(fare.tax)}</strong></div>
            ${feeHtml}
            ${couponHtml}
            ${walletHtml}
        </div>
        <hr class="my-2">
        <div class="d-flex justify-content-between fs-5"><span>Total</span><strong class="text-orange">${formatMoney(fare.total)}</strong></div>
    `;

    const useWalletCheck = document.getElementById('useWalletCheck');
    if (useWalletCheck) {
        useWalletCheck.addEventListener('change', (e) => {
            useWallet = e.target.checked;
            renderFare(selectedResult);
        });
    }

    document.getElementById('applyCouponBtn')?.addEventListener('click', () => {
        if (appliedCoupon) {
            appliedCoupon = null;
            renderFare(selectedResult);
            return;
        }

        const couponCode = document.getElementById('couponCodeInput').value.trim().toUpperCase();
        const couponMsg = document.getElementById('couponMessage');

        if (!couponCode) {
            couponMsg.innerHTML = `<span class="text-danger">Please enter a coupon code.</span>`;
            return;
        }

        const matchedOffer = window.activeOffers?.find(o => String(o.code).toUpperCase() === couponCode);

        if (isPremium && couponCode === 'JALDIPRO') {
            appliedCoupon = { code: 'JALDIPRO', value: 1000, type: 'flat' };
            couponMsg.innerHTML = `<span class="text-success">JALDIPRO applied! Flat ₹1000 off.</span>`;
        } else if (isPremium && couponCode === 'STAYPREMIUM' && activeType === 'hotels') {
            appliedCoupon = { code: 'STAYPREMIUM', value: 0.20, type: 'percent' };
            couponMsg.innerHTML = `<span class="text-success">STAYPREMIUM applied! 20% off on base fare.</span>`;
        } else if (matchedOffer) {
            appliedCoupon = { 
                code: matchedOffer.code, 
                value: Number(matchedOffer.discount_value), 
                type: matchedOffer.discount_type 
            };
            const discountText = matchedOffer.discount_type === 'percent' ? `${matchedOffer.discount_value}% off` : `Flat ₹${matchedOffer.discount_value} off`;
            couponMsg.innerHTML = `<span class="text-success">${matchedOffer.code} applied! ${discountText}.</span>`;
        } else {
            appliedCoupon = null;
            couponMsg.innerHTML = `<span class="text-danger">Invalid or expired coupon.</span>`;
        }
        renderFare(selectedResult);
    });

    document.querySelectorAll('.apply-suggested-coupon').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const code = e.target.dataset.code;
            const input = document.getElementById('couponCodeInput');
            if (input) input.value = code;
            document.getElementById('applyCouponBtn')?.click();
        });
    });
}

function renderPassengerForm() {
    const panel = document.getElementById('passengerPanel');
    if (!selectedResult) {
        panel.innerHTML = '';
        return;
    }
    const travelersCount = parseInt(document.getElementById('travelers')?.value) || 1;
    
    let autofillOptions = '';
    if (savedPassengersList.length > 0) {
        autofillOptions = `<option value="">-- Select Saved Passenger --</option>` + 
            savedPassengersList.map((p, i) => `<option value="${i}">${p.name} (${p.age}, ${p.gender})</option>`).join('');
    }

    let html = `<div class="d-flex justify-content-between align-items-center mt-3 mb-2"><h5>Passenger Details</h5></div>`;
    for (let i = 0; i < travelersCount; i++) {
        const p = (selectedResult.passengers && selectedResult.passengers[i]) || { name: '', age: '', gender: 'M' };
        
        let autofillDropdown = '';
        if (savedPassengersList.length > 0) {
            autofillDropdown = `
                <select class="form-select form-select-sm mb-2 border-primary text-primary fw-medium" onchange="window.autofillPassenger(this, ${i})">
                    ${autofillOptions}
                </select>
            `;
        }

        html += `
            <div class="mb-3 p-2 border rounded bg-light">
                <label class="form-label small fw-bold mb-1">Passenger ${i + 1} <span class="text-orange ms-1" id="psgSeatLabel-${i}"></span></label>
                ${autofillDropdown}
                <input type="text" class="form-control form-control-sm mb-2 passenger-name" id="psgName-${i}" placeholder="Full Name" value="${p.name || ''}" required>
                <div class="d-flex gap-2">
                    <input type="number" class="form-control form-control-sm passenger-age" id="psgAge-${i}" placeholder="Age" min="1" max="120" value="${p.age || ''}" required>
                    <select class="form-select form-select-sm passenger-gender" id="psgGender-${i}">
                        <option value="M" ${p.gender === 'M' ? 'selected' : ''}>Male</option>
                        <option value="F" ${p.gender === 'F' ? 'selected' : ''}>Female</option>
                    </select>
                </div>
            </div>
        `;
    }
    panel.innerHTML = html;
    updatePassengerSeatLabels();

    window.autofillPassenger = function(selectEl, index) {
        const pIndex = selectEl.value;
        if (pIndex !== '') {
            const pass = savedPassengersList[pIndex];
            if (pass) {
                document.getElementById('psgName-' + index).value = pass.name;
                document.getElementById('psgAge-' + index).value = pass.age;
                document.getElementById('psgGender-' + index).value = pass.gender;
            }
        }
    };
}

function updatePassengerSeatLabels() {
    const travelersCount = parseInt(document.getElementById('travelers')?.value) || 1;
    for (let i = 0; i < travelersCount; i++) {
        const label = document.getElementById(`psgSeatLabel-${i}`);
        if (label) {
            label.textContent = selectedSeats[i] ? `(Seat: ${selectedSeats[i]})` : '';
        }
    }
}

async function renderSeatMap() {
    if (!['flights', 'buses', 'trains'].includes(activeType)) {
        document.getElementById('seatMapPanel')?.remove();
        selectedSeats = [];
        seatFeeAmount = 0;
        return;
    }

    let container = document.getElementById('seatMapPanel');
    if (!container) {
        container = document.createElement('div');
        container.id = 'seatMapPanel';
        container.className = 'mt-4 mb-4 mt-lg-0';
        
        const farePanel = document.getElementById('farePanel');
        farePanel.parentNode.insertBefore(container, farePanel.nextElementSibling);
    }

    // Show loading state while fetching real booked seats
    container.innerHTML = `<div class="text-center py-4 border rounded bg-white"><div class="spinner-border text-orange spinner-border-sm mb-2"></div><div class="small">Loading seat map...</div></div>`;

    let bookedSeats = [];
    let pendingSeats = [];
    try {
        const seatData = await API.request(`/search/seats?type=${activeType}&name=${encodeURIComponent(selectedResult.name)}`);
        bookedSeats = seatData.bookedSeats || seatData.seats || [];
        pendingSeats = seatData.pendingSeats || [];
    } catch (e) {
        console.error('Failed to load booked seats', e);
    }

    let rows = activeType === 'buses' ? 6 : 10;
    let cols = activeType === 'buses' ? 4 : 6;
    let letters = activeType === 'buses' ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C', 'D', 'E', 'F'];

    let totalGridSeats = rows * cols;

    // Simulate booked seats to match API inventory availability dynamically
    if (selectedResult && selectedResult.seats && selectedResult.seats < totalGridSeats) {
        let seatsToBook = totalGridSeats - selectedResult.seats;
        if (bookedSeats.length < seatsToBook) {
            let additionalSeatsToBook = seatsToBook - bookedSeats.length;
            let allSeatIds = [];
            for (let r = 1; r <= rows; r++) {
                for (let c = 0; c < cols; c++) {
                    let sId = `${r}${letters[c]}`;
                    if (!bookedSeats.includes(sId) && !pendingSeats.includes(sId)) {
                        allSeatIds.push(sId);
                    }
                }
            }
            let seed = selectedResult.name.split('').reduce((a, b) => a + b.charCodeAt(0), 0);
            const random = () => { const x = Math.sin(seed++) * 10000; return x - Math.floor(x); };
            allSeatIds.sort(() => random() - 0.5);
            bookedSeats.push(...allSeatIds.slice(0, additionalSeatsToBook));
        }
    }

    let isPlane = activeType === 'flights';
    let containerShape = isPlane 
        ? 'border: 3px solid #e2e8f0; border-radius: 140px 140px 40px 40px; padding: 40px 20px; background: white; max-width: 280px; margin: 0 auto; box-shadow: 0 10px 30px rgba(0,0,0,0.08); position: relative;' 
        : 'border: 3px solid #e2e8f0; border-radius: 15px; padding: 20px; background: white; max-width: 280px; margin: 0 auto;';

    let cockpitHTML = isPlane 
        ? `<div class="text-center mb-4 pb-3 border-bottom border-2"><div style="width: 40px; height: 30px; border: 3px solid #e2e8f0; border-radius: 50px 50px 0 0; margin: 0 auto 10px; background: #f8f9fa;"></div><span class="muted small fw-bold text-uppercase tracking-wide">Cockpit</span></div>` 
        : `<div class="text-center muted small fw-bold mb-3 border-bottom border-2 pb-2 text-uppercase tracking-wide">Front / Driver</div>`;

    let html = `<h6 class="mb-3">Select your seat</h6><div class="mt-3" style="${containerShape}">`;
    html += cockpitHTML;
    html += `<div class="d-flex flex-column gap-2" style="max-width: 100%; margin: 0 auto;">`;

    for (let r = 1; r <= rows; r++) {
        html += `<div class="d-flex justify-content-between gap-1">`;
        for (let c = 0; c < cols; c++) {
            if (c === Math.floor(cols / 2)) html += `<div style="width: 20px;"></div>`; // Aisle / Rasta
            const seatId = `${r}${letters[c]}`;
            const isBooked = bookedSeats.includes(seatId);
            const isPending = pendingSeats.includes(seatId);
            
            let btnClass = 'btn-outline-primary';
            let isDisabled = false;
            
            if (isBooked) {
                btnClass = 'btn-secondary disabled';
                isDisabled = true;
            } else if (isPending) {
                btnClass = 'btn-warning disabled text-white border-warning';
                isDisabled = true;
            }
            
            html += `<button type="button" class="btn btn-sm ${btnClass} seat-btn fw-bold" style="width: 36px; padding: 4px 0; font-size: 12px; ${isDisabled ? 'cursor: not-allowed; opacity: 0.6;' : ''}" data-seat="${seatId}" ${isDisabled ? 'disabled' : ''}>${seatId}</button>`;
        }
        html += `</div>`;
    }

    html += `</div></div>`;
    html += `<div class="d-flex justify-content-center gap-3 mt-3 small text-muted">
        <div class="d-flex align-items-center gap-1"><span class="d-inline-block bg-secondary rounded-circle" style="width: 10px; height: 10px;"></span> Booked</div>
        <div class="d-flex align-items-center gap-1"><span class="d-inline-block bg-warning rounded-circle" style="width: 10px; height: 10px;"></span> Pending</div>
        <div class="d-flex align-items-center gap-1"><span class="d-inline-block border border-primary rounded-circle" style="width: 10px; height: 10px;"></span> Available</div>
    </div>`;
    html += `<div class="text-center mt-3 small bg-light border rounded p-2" id="seatSelectionText">No seat selected</div>`;
    container.innerHTML = html;

    selectedSeats = [];
    seatFeeAmount = 0;

    container.querySelectorAll('.seat-btn:not(.disabled)').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const seatId = e.target.dataset.seat;
            const travelersCount = parseInt(document.getElementById('travelers')?.value) || 1;

            if (selectedSeats.includes(seatId)) {
                selectedSeats = selectedSeats.filter(s => s !== seatId);
                e.target.classList.remove('btn-primary', 'text-white');
                e.target.classList.add('btn-outline-primary');
            } else {
                if (selectedSeats.length >= travelersCount) {
                    Swal.fire({ icon: 'info', title: 'Seat Limit Reached', text: `You can only select up to ${travelersCount} seat(s) for the number of travelers chosen.` });
                    return;
                }
                selectedSeats.push(seatId);
                e.target.classList.remove('btn-outline-primary');
                e.target.classList.add('btn-primary', 'text-white');
            }
            
            seatFeeAmount = 0;
            let seatLabels = [];
            let baseFee = activeType === 'flights' ? 250 : activeType === 'buses' ? 50 : 100;
            
            selectedSeats.forEach(seat => {
                let seatLetter = seat.slice(-1);
                let seatRowMatch = seat.match(/\d+/);
                let seatRow = seatRowMatch ? parseInt(seatRowMatch[0]) : 1;
                
                // Smarter markup based on seat letter & deck prefix
                let isWindow = activeType === 'buses' ? ['A', 'D', 'C'].includes(seatLetter) : ['A', 'F'].includes(seatLetter);
                let isAisle = activeType === 'buses' ? ['B'].includes(seatLetter) : ['C', 'D'].includes(seatLetter);
                
                let markup = 0;
                if (isWindow) markup += activeType === 'flights' ? 200 : 50; 
                if (isAisle) markup += activeType === 'flights' ? 50 : 0; 
                if (seatRow <= 4) markup += activeType === 'flights' ? 150 : 25; // Premium front rows
                
                // Sleeper markup
                if (seat.startsWith('U') || activeType === 'trains') markup += 150;
                
                seatFeeAmount += baseFee + markup;
                seatLabels.push(`<strong>${seat}</strong>`);
            });
            
            if (selectedSeats.length > 0) {
                document.getElementById('seatSelectionText').innerHTML = `Selected: ${seatLabels.join(', ')} <span class="text-success">(+ ${formatMoney(seatFeeAmount)})</span>`;
            } else {
                document.getElementById('seatSelectionText').innerHTML = `No seat selected`;
            }

            updatePassengerSeatLabels();
            renderFare(selectedResult);
        });
    });
}

function renderResults(results, page = 1) {
    const target = document.getElementById('results');
    if (!results.length) {
        target.innerHTML = '<div class="panel text-center py-5"><i class="bi bi-search fs-1 text-muted"></i><h5 class="mt-3">No results found</h5><p class="text-muted">Try adjusting your filters or search criteria.</p></div>';
        return;
    }

    const formatTimeOnly = (dateStr) => {
        if (!dateStr) return ''; // For packages/hotels, date might be empty
        if (!dateStr) return '--:--';
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return dateStr.split(' ')[1]?.substring(0, 5) || dateStr.split('T')[1]?.substring(0, 5) || '--:--';
        return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
    };
    
    const formatDateOnly = (dateStr) => {
        if (!dateStr) return '';
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return dateStr.split(' ')[0] || dateStr;
        return d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
    };

    currentPage = page;
    const startIndex = (page - 1) * resultsPerPage;
    const endIndex = startIndex + resultsPerPage;
    const paginatedResults = results.slice(startIndex, endIndex);

    lastSearchResults = results;

    let resultsHtml = paginatedResults.map(item => {
        const isTransport = ['flights', 'trains', 'buses'].includes(activeType);
        const icon = activeType === 'flights' ? 'bi-airplane' : 
                     activeType === 'trains' ? 'bi-train-front' : 
                     activeType === 'buses' ? 'bi-bus-front' : 
                     activeType === 'packages' ? 'bi-suitcase' : // Specific icon for packages
                     'bi-building'; // Default to hotel icon for others
        const detailButton = prepareAiDetailButton(item);
        
        let centerSection = '';
        if (isTransport) {
            const parts = (item.route || '').split(/->|-/);
            const fromCity = parts[0]?.trim() || '';
            const toCity = parts[1]?.trim() || '';
            
            centerSection = `
                <div class="col-12 col-md-5 text-center my-3 my-md-0">
                    <div class="d-flex align-items-center justify-content-center gap-3">
                        <div class="text-end" style="flex: 1;">
                            <div class="fw-bold fs-5">${formatTimeOnly(item.departureDate)}</div>
                            <div class="small text-muted text-truncate" title="${fromCity}">${fromCity}</div>
                            <div class="small fw-semibold text-secondary">${formatDateOnly(item.departureDate)}</div>
                        </div>
                        <div class="px-2 position-relative" style="flex: 1.5;">
                            <div class="small text-muted mb-1">${item.duration || (item.stops === 0 ? 'Non-stop' : (item.stops ? item.stops + ' Stop(s)' : ''))}</div>
                            <div class="border-bottom border-2 border-orange position-relative">
                                <i class="bi ${icon}-fill text-orange position-absolute top-50 start-50 translate-middle bg-white px-1"></i>
                            </div>
                            <div class="small text-muted mt-1">${item.class || item.type || ''}</div>
                        </div>
                        <div class="text-start" style="flex: 1;">
                            <div class="fw-bold fs-5">${formatTimeOnly(item.arrivalDate || item.departureDate)}</div>
                            <div class="small text-muted text-truncate" title="${toCity}">${toCity}</div>
                            <div class="small fw-semibold text-secondary">${item.arrivalDate ? formatDateOnly(item.arrivalDate) : formatDateOnly(item.departureDate)}</div>
                        </div>
                    </div>
                </div>
            `;
        } else {
            centerSection = `
                <div class="col-12 col-md-5 my-3 my-md-0">
                    <div class="fw-bold fs-5">${item.city || item.destination || item.route || ''}</div>
                    <div class="small text-muted mt-1">
                        ${activeType === 'packages' ? item.duration + (item.theme ? ` - ${item.theme}` : '') :
                           item.duration || item.address || item.theme || ''
                        }
                    </div>
                    <div class="small text-success mt-1"><i class="bi bi-star-fill"></i> ${item.rating || '4.5'} / 5</div>
                </div>
            `;
        }

        return `
        <article class="result-card shadow-sm mb-4 p-3 border rounded bg-white tilt-card-dynamic">
            <div class="row align-items-center">
                <div class="col-12 col-md-3 border-md-end">
                    <div class="d-flex align-items-center gap-2 mb-2">
                        <i class="bi ${icon} text-orange fs-4"></i>
                        <h5 class="mb-0 fw-bold text-truncate" title="${item.provider}">${item.provider}</h5>
                    </div>
                    <small class="text-muted badge bg-light text-dark border">${item.name}</small>
                </div>
                
                ${centerSection}

                <div class="col-12 col-md-4 text-md-end text-center border-md-start ps-md-4 mt-3 mt-md-0">
                    <h3 class="text-orange fw-bold mb-1">${formatMoney(item.price)}</h3>
                    <div class="small text-muted mb-2">per booking</div>
                    ${item.seats ? `<div class="small fw-semibold mb-2 ${item.seats < 10 ? 'text-danger' : 'text-success'}"><i class="bi bi-person-fill"></i> ${item.seats} seats left</div>` : ''}
                    <button class="btn btn-orange w-100 select-result shadow-sm" data-id="${item.id}">${params.get('action') === 'draft' ? 'Select & Add Passengers' : 'Select'}</button>
                    ${params.get('action') === 'draft' ? '' : `<button class="btn btn-outline-primary w-100 mt-2 add-draft-result shadow-sm" data-id="${item.id}"><i class="bi bi-bookmark-plus me-1"></i> Quick Save</button>`}
                    ${detailButton}
                </div>
            </div>
        </article>
        `;
    }).join('');
    
    const pageCount = Math.ceil(results.length / resultsPerPage);
    let paginationHtml = '';
    if (pageCount > 1) {
        paginationHtml += `<nav aria-label="Search results navigation" class="d-flex justify-content-center mt-4"><ul class="pagination shadow-sm">`;
        paginationHtml += `<li class="page-item ${page === 1 ? 'disabled' : ''}"><a class="page-link" href="#" data-page="${page - 1}">&laquo;</a></li>`;
        
        for (let i = 1; i <= pageCount; i++) {
            paginationHtml += `<li class="page-item ${i === page ? 'active' : ''}"><a class="page-link" href="#" data-page="${i}">${i}</a></li>`;
        }
        
        paginationHtml += `<li class="page-item ${page === pageCount ? 'disabled' : ''}"><a class="page-link" href="#" data-page="${page + 1}">&raquo;</a></li>`;
        paginationHtml += `</ul></nav>`;
    }

    target.innerHTML = resultsHtml + paginationHtml;

    document.querySelectorAll('.pagination .page-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const newPage = parseInt(e.target.dataset.page);
            if (newPage && newPage !== currentPage) renderResults(results, newPage);
        });
    });
    document.querySelectorAll('.select-result').forEach(button => {
        button.addEventListener('click', async () => {
            selectedResult = results.find(item => String(item.id) === button.dataset.id);
            seatFeeAmount = 0;
            selectedSeats = [];
            renderFare(selectedResult);
            renderPassengerForm();
            await renderSeatMap();
            document.getElementById('passengerPanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    });

    document.querySelectorAll('.add-draft-result').forEach(button => {
        button.addEventListener('click', async () => {
            const id = button.dataset.id;
            const item = results.find(r => String(r.id) === String(id));
            if (!item) return;

            if (!API.token) {
                const authModalEl = document.getElementById('authModal');
                if (authModalEl) new bootstrap.Modal(authModalEl).show();
                else requireLogin();
                return;
            }

            try {
                const originalText = button.innerHTML;
                button.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Saving...';
                button.disabled = true;

                await API.request('/bookings', {
                    method: 'POST',
                    body: JSON.stringify({
                        bookingType: activeType,
                        details: item,
                        isDraft: true
                    })
                });

                button.innerHTML = '<i class="bi bi-check-lg me-1"></i> Saved to DB';
                button.classList.replace('btn-outline-primary', 'btn-success');
                button.classList.add('text-white');

                if (typeof Swal !== 'undefined') {
                    Swal.fire({ icon: 'success', title: 'Saved to Drafts', text: `${item.name || item.provider} saved! Add passengers to reserve your seats for 1 hour.`, toast: true, position: 'top-end', timer: 4500, showConfirmButton: false });
                }
            } catch (error) {
                Swal.fire({ icon: 'error', title: 'Save Failed', text: 'Failed to save to database: ' + error.message });
                button.disabled = false;
                button.innerHTML = '<i class="bi bi-bookmark-plus me-1"></i> Quick Save';
            }
        });
    });

    setAiDetailButtonListeners();
}

async function runSearch() {
    setActiveTab();
    currentPage = 1;
    
    selectedResult = null;
    seatFeeAmount = 0;
    selectedSeats = [];
    appliedCoupon = null;
    const aiPanel = document.getElementById('aiDetailPanel');
    if (aiPanel) {
        aiPanel.classList.add('d-none');
        aiPanel.innerHTML = '';
    }
    document.getElementById('farePanel').innerHTML = 'Select a result to continue.';
    document.getElementById('seatMapPanel')?.remove();
    document.getElementById('passengerPanel').innerHTML = '';
    
    const resultsTarget = document.getElementById('results');
    resultsTarget.innerHTML = `
        <div class="panel text-center py-5">
            <div class="spinner-border text-orange" role="status">
                <span class="visually-hidden">Loading...</span>
            </div>
            <h5 class="mt-3">Searching...</h5>
            <p class="text-muted">Finding the best options for you.</p>
        </div>
    `;
    const maxPrice = document.getElementById('maxPrice')?.value || 30000;
    
    // Get form inputs to read the latest value, fallback to URL params
    const fromInput = document.getElementById('from') || document.querySelector('[name="from"]');
    const toInput = document.getElementById('to') || document.querySelector('[name="to"]');
    const dateInput = document.getElementById('date') || document.querySelector('[name="date"]');
    const returnDateInput = document.getElementById('returnDate') || document.querySelector('[name="returnDate"]');
    const travelersInput = document.getElementById('travelers');
    const trainClassInput = document.getElementById('trainClass');
    const themeInput = document.getElementById('theme');

    const from = fromInput ? fromInput.value : (params.get('from') || '');
    const to = toInput ? toInput.value : (params.get('to') || '');
    const date = dateInput ? dateInput.value : (params.get('date') || '');
    const returnDate = returnDateInput ? returnDateInput.value : (params.get('returnDate') || '');
    const travelers = travelersInput?.value || params.get('travelers') || '1';
    const trainClass = trainClassInput?.value || params.get('trainClass') || '';
    const theme = themeInput?.value || params.get('theme') || '';
    
    const isTransport = ['flights', 'trains', 'buses'].includes(activeType);
    
    if (activeType === 'hotels') {
        if (!from) {
            document.getElementById('results').innerHTML = `<div class="panel text-center py-5"><i class="bi bi-building fs-1 text-muted"></i><h5 class="mt-3">Where to stay?</h5><p class="text-muted">Please choose a city to find hotels.</p></div>`;
            return;
        }
    } else if (!to || (isTransport && !from)) {
        const msg = isTransport ? 'origin and destination' : 'destination';
        document.getElementById('results').innerHTML = `<div class="panel text-center py-5"><i class="bi bi-geo-alt fs-1 text-muted"></i><h5 class="mt-3">Where to?</h5><p class="text-muted">Please select your ${msg} to start searching.</p></div>`;
        return;
    }

    // Frontend Validation to prevent Same Origin & Destination API calls (e.g. DEL to DEL)
    if (from && to && from === to && ['flights', 'trains', 'buses'].includes(activeType)) {
        document.getElementById('results').innerHTML = '<div class="panel text-center py-4 text-danger"><i class="bi bi-exclamation-triangle fs-3 d-block mb-2"></i> Origin and Destination cannot be the same. Please change your selection.</div>';
        return;
    }

    let queryStr = `?maxPrice=${encodeURIComponent(maxPrice)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&date=${encodeURIComponent(date)}${returnDate ? '&returnDate='+encodeURIComponent(returnDate) : ''}&travelers=${encodeURIComponent(travelers)}`;
    
    if (activeType === 'trains' && trainClass) {
        queryStr += `&trainClass=${encodeURIComponent(trainClass)}`;
    }
    if (activeType === 'packages' && theme) {
        queryStr += `&theme=${encodeURIComponent(theme)}`;
    }

    const data = await API.request(`/search/${activeType}${queryStr}`);
    if (data.results) {
        renderResults(data.results, 1);
    } else {
        throw new Error("No results found in API response.");
    }
}

let choicesFrom = null;
let choicesTo = null;

async function populateCities(type) {
    const fromInput = document.getElementById('from') || document.querySelector('[name="from"]');
    const toInput = document.getElementById('to') || document.querySelector('[name="to"]');
    if (!fromInput || !toInput || fromInput.tagName !== 'SELECT') return;

    if (choicesFrom) { choicesFrom.destroy(); choicesFrom = null; }
    if (choicesTo) { choicesTo.destroy(); choicesTo = null; }

    fromInput.innerHTML = '<option value="" disabled selected>Loading...</option>';
    toInput.innerHTML = '<option value="" disabled selected>Loading...</option>';

    let cities = [];
    try {
        cities = await API.getCities(type);
    } catch (e) {
        console.error('Failed to load cities:', e);
    }

    if (type === 'hotels' || type === 'packages') {
        fromInput.innerHTML = '<option value="" disabled selected>Select Destination</option>';
        if (toInput) toInput.innerHTML = '<option value="" disabled selected>Select Destination</option>';
    } else if (type === 'trains') {
        fromInput.innerHTML = '<option value="" disabled selected>Select Source Station</option>';
        if (toInput) toInput.innerHTML = '<option value="" disabled selected>Select Destination</option>';
    } else {
        fromInput.innerHTML = '<option value="" disabled selected>Select Origin</option>';
        if (toInput) toInput.innerHTML = '<option value="" disabled selected>Select Destination</option>';
    }

    cities.forEach(item => {
        if (type === 'hotels' || type === 'packages') {
            fromInput.add(new Option(item.city, item.city));
            if (toInput) toInput.add(new Option(item.city, item.city));
        } else {
            let locationText = item.location || item.airport || '';
            if (type === 'trains' && locationText.toLowerCase().includes('airport')) locationText = `${item.city.replace(/ Station$/i, '')} Railway Station`;
            if (type === 'buses' && locationText.toLowerCase().includes('airport')) locationText = `${item.city.replace(/ Station$/i, '')} Bus Stand`;
            
            const text = locationText ? `${item.city} (${item.code}) - ${locationText}` : `${item.city} (${item.code})`;
            fromInput.add(new Option(text, item.code));
            if (toInput) toInput.add(new Option(text, item.code));
        }
    });

    if (window.Choices) {
        choicesFrom = new Choices(fromInput, { searchEnabled: true, itemSelectText: '' });
        choicesTo = new Choices(toInput, { searchEnabled: true, itemSelectText: '' });
    }
}

document.querySelectorAll('[data-type]').forEach(button => {
    button.addEventListener('click', async () => {
        activeType = button.dataset.type;
        const url = new URL(window.location.href);
        url.searchParams.set('type', activeType);
        history.replaceState(null, '', url);
        await populateCities(activeType);
        runSearch().catch(error => Swal.fire({ icon: 'error', title: 'Search Error', text: error.message }));
    });
});

document.getElementById('searchForm')?.addEventListener('submit', event => {
    event.preventDefault();
    runSearch().catch(error => Swal.fire({ icon: 'error', title: 'Search Error', text: error.message }));
});

document.getElementById('bookBtn')?.addEventListener('click', async () => {
    if (!selectedResult) {
        Swal.fire({ icon: 'info', title: 'No Selection', text: 'Please select a flight, train, or hotel first.' });
        return;
    }
    const travelersCount = parseInt(document.getElementById('travelers')?.value) || 1;
    if (['flights', 'buses', 'trains'].includes(activeType) && selectedSeats.length !== travelersCount) {
        Swal.fire({ icon: 'warning', title: 'Seat Selection Required', text: `Please select exactly ${travelersCount} seat(s) from the seat map before booking.` });
        return;
    }
    
    const passengerNames = document.querySelectorAll('.passenger-name');
    const passengerAges = document.querySelectorAll('.passenger-age');
    const passengerGenders = document.querySelectorAll('.passenger-gender');
    
    let passengers = [];
    for (let i = 0; i < travelersCount; i++) {
        const name = passengerNames[i]?.value.trim();
        const age = passengerAges[i]?.value;
        const gender = passengerGenders[i]?.value;
        
        if (!name || !age) {
            Swal.fire({ icon: 'warning', title: 'Missing Details', text: `Please fill out the name and age for Passenger ${i + 1}.` });
            return;
        }
        passengers.push({ name, age, gender, seat: selectedSeats[i] || null });
    }
    
    // Show Modal if user is not logged in
    if (!API.token) {
        const authModalEl = document.getElementById('authModal');
        if (authModalEl) {
            let modal = bootstrap.Modal.getInstance(authModalEl) || new bootstrap.Modal(authModalEl);
            modal.show();
        } else {
            requireLogin();
        }
        return;
    }
    
    const btn = document.getElementById('bookBtn');
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span> Processing...';
    
    if (params.get('action') === 'draft') {
        try {
            const travelDate = document.getElementById('date')?.value || selectedResult.departureDate || null;
            const bookingDetails = {
                ...selectedResult,
                travelers: travelersCount,
                passengers,
                departureDate: travelDate
            };
            if (selectedSeats.length > 0) bookingDetails.seat = selectedSeats.join(', ');
            
            await API.request('/bookings', {
                method: 'POST',
                body: JSON.stringify({
                    bookingType: activeType,
                    details: bookingDetails,
                    isDraft: true
                })
            });
            
            btn.innerHTML = '<i class="bi bi-check-circle-fill"></i> Draft Saved';
            btn.classList.replace('btn-outline-primary', 'btn-success');
            
            if (typeof Swal !== 'undefined') {
                Swal.fire('Draft Saved!', 'Your itinerary and seats are securely reserved for 1 hour. Please complete your booking before it expires.', 'success').then(() => {
                    window.location.href = '/pages/dashboard.html#wishlist';
                });
            } else {
                window.location.href = '/pages/dashboard.html#wishlist'; // Fallback
            }
        } catch (error) {
            Swal.fire({ icon: 'error', title: 'Save Failed', text: 'Failed to save draft: ' + error.message });
            btn.disabled = false;
            btn.innerHTML = originalText;
        }
        return;
    }

    try {
        const fare = fareBreakdown(selectedResult);
        const travelDate = document.getElementById('date')?.value || selectedResult.departureDate || null;
        const bookingDetails = {
            ...selectedResult,
            total: fare.grossTotal,
            payableAmount: fare.total,
            travelers: travelersCount,
            passengers,
            departureDate: travelDate
        };
        if (selectedSeats.length > 0) bookingDetails.seat = selectedSeats.join(', ');
        if (fare.walletDeduction > 0) bookingDetails.walletUsed = fare.walletDeduction;
        
        const booking = await API.request('/bookings', {
            method: 'POST',
            body: JSON.stringify({
                bookingType: activeType,
                details: bookingDetails
            })
        });

        const selectedMethod = document.getElementById('paymentMethod').value;
        if (selectedMethod !== 'Wallet') {
            const redirectMethod = selectedMethod === 'UPI' ? 'Google Pay' : selectedMethod;
            window.location.href = `/pages/wallet-payment.html?amount=${fare.total}&purpose=booking&bookingId=${booking.booking.id}&method=${redirectMethod}&walletUsed=${fare.walletDeduction}`;
            return;
        }

        await API.request('/payments', {
            method: 'POST',
            body: JSON.stringify({
                bookingId: booking.booking.id,
                amount: fare.total,
                method: selectedMethod,
                walletUsed: fare.walletDeduction
            })
        });
        
        btn.innerHTML = '<i class="bi bi-check-circle-fill"></i> Booking Confirmed';
        btn.classList.replace('btn-orange', 'btn-success');
        
        const successModalEl = document.getElementById('bookingSuccessModal');
        if (successModalEl) {
            // Trigger the confetti celebration
            if (typeof confetti === 'function') {
                confetti({
                    particleCount: 150,
                    spread: 80,
                    origin: { y: 0.6 },
                    colors: ['#f97316', '#10b981', '#3b82f6', '#fbbf24']
                });
            }
            new bootstrap.Modal(successModalEl).show();
        } else {
            window.location.href = '/pages/dashboard.html#history';
        }
    } catch (error) {
        Swal.fire({ icon: 'error', title: 'Booking Failed', text: error.message });
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
});

document.getElementById('travelers')?.addEventListener('change', () => {
    if (selectedResult) {
        // Clear seats and re-calculate if traveler count changes
        selectedSeats = [];
        seatFeeAmount = 0;
        document.querySelectorAll('.seat-btn.btn-primary').forEach(b => {
            b.classList.remove('btn-primary', 'text-white');
            b.classList.add('btn-outline-primary');
        });
        document.getElementById('seatSelectionText').innerHTML = 'No seat selected';
        renderFare(selectedResult);
        renderPassengerForm();
    }
});

async function fetchWalletBalance() {
    if (!API.token) return;
    try {
        const dashData = await API.request('/dashboard/me');
        walletBalance = dashData.wallet?.balance || 0;
        window.activeOffers = dashData.offers || [];
    } catch (e) {
        console.error('Failed to fetch wallet balance', e);
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    // Load profile to get saved passengers seamlessly
    if (API.token) {
        API.request('/user/profile').then(res => {
            savedPassengersList = res.savedPassengers || [];
            const u = API.user || {};
            u.savedPassengers = savedPassengersList;
            API.setSession({ token: API.token, user: u });
        }).catch(() => {});
    }

    // Draft Mode UI Modifications
    if (params.get('action') === 'draft') {
        const pageEyebrow = document.getElementById('pageEyebrow');
        const pageTitle = document.getElementById('pageTitle');
        const pageDesc = document.getElementById('pageDesc');
        
        if (pageEyebrow) pageEyebrow.innerHTML = '<span class="bg-orange text-white px-2 py-1 rounded small fw-bold"><i class="bi bi-pencil-square me-1"></i> Trip Draft Mode</span>';
        if (pageTitle) pageTitle.textContent = 'Draft your custom itinerary';
        if (pageDesc) pageDesc.textContent = 'Explore packages and hotels. We have pre-filled your favorite destination!';
        
        if (!params.get('to') && API.token) {
            try {
                const dashData = await API.request('/dashboard/me');
                if (dashData.savedDestinations && dashData.savedDestinations.length > 0) {
                    params.set('to', dashData.savedDestinations[0]);
                }
            } catch (e) {}
        }

        // Modify right panel instead of hiding it in Draft Mode
        const paymentMethod = document.getElementById('paymentMethod');
        if (paymentMethod) {
            paymentMethod.style.display = 'none';
            if (paymentMethod.previousElementSibling) paymentMethod.previousElementSibling.style.display = 'none'; // 'Payment' title
        }
        const farePanel = document.getElementById('farePanel');
        if (farePanel) {
            const h4 = farePanel.parentElement.querySelector('h4');
            if (h4) h4.textContent = 'Draft Summary';
        }
        const bookBtn = document.getElementById('bookBtn');
        if (bookBtn) {
            bookBtn.textContent = 'Save Draft with Passengers';
            bookBtn.classList.replace('btn-orange', 'btn-outline-primary');
        }
    }

    // Checkout Mode UI Modifications
    if (params.get('action') === 'checkout') {
        const draftId = params.get('draftId');
        if (draftId && API.token) {
            try {
                const dashData = await API.request('/dashboard/me');
                const draft = dashData.tripDrafts.find(d => String(d.id) === String(draftId));
                if (draft) {
                    activeType = draft.bookingType || 'flights';
                    setActiveTab();
                    
                    const pageTitle = document.getElementById('pageTitle');
                    if (pageTitle) pageTitle.textContent = 'Confirm your booking';
                    const pageDesc = document.getElementById('pageDesc');
                    if (pageDesc) pageDesc.textContent = 'Review your drafted itinerary, passengers, and complete the payment.';
                    
                    const searchPanel = document.querySelector('.search-card, #searchForm')?.closest('.panel');
                    if (searchPanel) searchPanel.classList.add('d-none');
                    
                    selectedResult = draft.details;
                    if (!selectedResult.id) selectedResult.id = draft.id;

                    const travelersInput = document.getElementById('travelers');
                    if (travelersInput) travelersInput.value = selectedResult.travelers || (selectedResult.passengers?.length) || 1;

                    renderResults([selectedResult]);
                    
                    setTimeout(async () => {
                        const selectBtn = document.querySelector(`.select-result[data-id="${selectedResult.id}"]`);
                        if (selectBtn) selectBtn.style.display = 'none';
                        const draftBtn = document.querySelector(`.add-draft-result[data-id="${selectedResult.id}"]`);
                        if (draftBtn) draftBtn.style.display = 'none';
                        
                        await renderSeatMap();
                        
                        selectedSeats = selectedResult.seat ? selectedResult.seat.split(',').map(s=>s.trim()) : [];
                        renderPassengerForm();
                        let calculatedSeatFee = 0;
                        selectedSeats.forEach(sId => {
                            const btn = document.querySelector(`.seat-btn[data-seat="${sId}"]`);
                            if (btn && !btn.disabled) {
                                btn.classList.remove('btn-outline-primary');
                                btn.classList.add('btn-primary', 'text-white');
                            }
                            let baseFee = activeType === 'flights' ? 250 : activeType === 'buses' ? 50 : 100;
                            let markup = (sId.startsWith('U') || activeType === 'trains') ? 150 : 0;
                            calculatedSeatFee += baseFee + markup;
                        });
                        seatFeeAmount = calculatedSeatFee;
                        renderFare(selectedResult);
                    }, 200);
                }
            } catch (e) { console.error('Failed to load draft checkout:', e); }
        }
    }

    let fromInput = document.getElementById('from') || document.querySelector('[name="from"]');
    let toInput = document.getElementById('to') || document.querySelector('[name="to"]');
    const dateInput = document.getElementById('date') || document.querySelector('[name="date"]');
    const returnDateInput = document.getElementById('returnDate') || document.querySelector('[name="returnDate"]');
    const travelersInput = document.getElementById('travelers');
    
    if (dateInput) {
        const today = new Date().toISOString().split('T')[0];
        dateInput.min = today;
        if (returnDateInput) {
            returnDateInput.min = dateInput.value || today;
        }
        dateInput.addEventListener('change', (e) => {
            if (returnDateInput) {
                returnDateInput.min = e.target.value;
                if (returnDateInput.value && returnDateInput.value < e.target.value) {
                    returnDateInput.value = e.target.value;
                }
            }
        });
    } else if (returnDateInput) {
        returnDateInput.min = new Date().toISOString().split('T')[0];
    }

    // Dynamically convert inputs to select dropdowns
    function convertToSelect(el, placeholder) {
        if (!el || el.tagName !== 'INPUT') return el;
        const sel = document.createElement('select');
        sel.id = el.id; 
        sel.name = el.name || el.id;
        sel.className = el.className.replace('form-control', 'form-select');
        sel.required = el.required;
        sel.innerHTML = `<option value="" disabled selected>${placeholder}</option>`;
        el.parentNode.replaceChild(sel, el);
        return sel;
    }
    fromInput = convertToSelect(fromInput, 'Select Origin');
    toInput = convertToSelect(toInput, 'Select Destination');

    await populateCities(activeType);

    // Helper to safely match URL params (handles both 'Delhi' and 'DEL')
    function setSelectValue(select, val, choicesInstance) {
        if (!select) return;
        if (val) {
            const match = Array.from(select.options).find(o => o.value.toLowerCase() === val.toLowerCase() || o.text.toLowerCase().includes(val.toLowerCase()));
            if (match) {
                if (choicesInstance) {
                    choicesInstance.setChoiceByValue(match.value);
                } else {
                    select.value = match.value;
                }
                return;
            } else {
                // Add option dynamically if not in the list so search doesn't fail
                const text = val.charAt(0).toUpperCase() + val.slice(1);
                if (choicesInstance) {
                    choicesInstance.setChoices([{ value: val, label: text, selected: true }], 'value', 'label', false);
                } else {
                    select.add(new Option(text, val, true, true));
                }
            }
        }
    }

    // Auto-fill inputs with smart matching and fallback defaults to avoid DEL -> DEL error
    setSelectValue(fromInput, params.get('from'), choicesFrom);
    setSelectValue(toInput, params.get('to'), choicesTo);
    if (dateInput && params.get('date')) dateInput.value = params.get('date');
    if (returnDateInput && params.get('returnDate')) returnDateInput.value = params.get('returnDate');
    if (returnDateInput && dateInput && dateInput.value) returnDateInput.min = dateInput.value;
    if (travelersInput && params.get('travelers')) travelersInput.value = params.get('travelers');


    // Send OTP for Modal Login
    document.getElementById('sendModalOtpBtn')?.addEventListener('click', async () => {
        const email = document.getElementById('modalIdentifier').value.trim();
        if (!email) {
            Swal.fire({ icon: 'warning', title: 'Input Required', text: 'Please enter your email or phone first.', target: '#authModal' });
            return;
        }
        const btn = document.getElementById('sendModalOtpBtn');
        btn.disabled = true;
        btn.textContent = 'Sending...';

        try {
            const res = await API.request('/auth/otp/send', {
                method: 'POST',
                body: JSON.stringify({ purpose: 'login', email })
            });
            
            if (res.demoOtp) {
                Swal.fire({ icon: 'info', title: 'Demo OTP', html: `Your OTP is: <strong>${res.demoOtp}</strong>`, target: '#authModal' });
                document.getElementById('modalOtp').value = res.demoOtp;
            } else {
                Swal.fire({ icon: 'success', title: 'OTP Sent', text: 'Please check your email inbox.', target: '#authModal' });
            }
        } catch (error) {
            Swal.fire({ icon: 'error', title: 'OTP Error', text: error.message, target: '#authModal' });
        } finally {
            btn.disabled = false;
            btn.textContent = 'Send OTP';
        }
    });

    // Setup Inline Login Modal Listeners
    document.getElementById('modalLoginForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errorEl = document.getElementById('modalAuthError');
        errorEl.classList.add('hidden');
        const btn = e.target.querySelector('button[type="submit"]');
        const originalText = btn.textContent;
        btn.textContent = 'Logging in...';
        btn.disabled = true;
        try {
            const data = await API.request('/auth/login', {
                method: 'POST',
                body: JSON.stringify({
                    identifier: document.getElementById('modalIdentifier').value.trim(),
                    password: document.getElementById('modalPassword').value,
                    otp: document.getElementById('modalOtp').value.trim()
                })
            });
            API.setSession(data);
            bootstrap.Modal.getInstance(document.getElementById('authModal'))?.hide();
            if (typeof updateNavState === 'function') updateNavState();
            await fetchWalletBalance();
            renderFare(selectedResult);
            document.getElementById('bookBtn').click(); // Auto trigger booking
        } catch (error) {
            errorEl.textContent = error.message;
            errorEl.classList.remove('hidden');
        } finally {
            btn.textContent = originalText;
            btn.disabled = false;
        }
    });

    window.handleGoogleResponseModal = async function(response) {
        const errorEl = document.getElementById('modalAuthError');
        errorEl.classList.add('hidden');
        try {
            const data = await API.request('/auth/google', { method: 'POST', body: JSON.stringify({ credential: response.credential }) });
            API.setSession(data);
            bootstrap.Modal.getInstance(document.getElementById('authModal'))?.hide();
            if (typeof updateNavState === 'function') updateNavState();
            await fetchWalletBalance();
            renderFare(selectedResult);
            document.getElementById('bookBtn').click();
        } catch (error) {
            errorEl.textContent = error.message;
            errorEl.classList.remove('hidden');
        }
    };

    document.getElementById('aiPromptForm')?.addEventListener('submit', async (event) => {
        event.preventDefault();
        const promptInput = document.getElementById('aiPrompt');
        if (!promptInput || !promptInput.value.trim()) return;

        const message = promptInput.value.trim();
        promptInput.value = '';
        try {
            await queryAiAssistant(message);
        } catch (error) {
            console.error('AI query failed:', error);
        }
    });

    if (document.getElementById('googleButtonWrapperModal')) {
        let clientId = null;
        API.request('/auth/config/google')
            .then(googleConfig => {
                if (googleConfig?.clientId) {
                    clientId = googleConfig.clientId;
                    
                    const checkGoogle = setInterval(() => {
                        if (typeof google !== 'undefined') {
                            clearInterval(checkGoogle);
                            google.accounts.id.initialize({
                                client_id: clientId,
                                callback: window.handleGoogleResponseModal
                            });
                            google.accounts.id.renderButton(document.getElementById('googleButtonWrapperModal'), { theme: 'outline', size: 'large', width: '100%' });
                        }
                    }, 100);
                }
            })
            .catch(err => {
                document.getElementById('googleButtonWrapperModal').innerHTML = `<div class="alert alert-warning small p-2 text-center w-100">Google Sign-In is currently unavailable.</div>`;
            });
    }

    // navLogoutBtn click is handled globally by api.js

    fetchWalletBalance();
    document.querySelector(`[data-type="${activeType}"]`)?.classList.add('active');
    if (params.get('action') !== 'checkout') {
        runSearch().catch(error => Swal.fire({ icon: 'error', title: 'Search Error', text: error.message }));
    }
});
