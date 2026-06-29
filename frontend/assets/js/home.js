const categories = ['flights', 'trains', 'buses', 'hotels', 'packages'];
let activeCategory = 'flights';

let homeChoicesFrom = null;
let homeChoicesTo = null;

async function loadHomeCities() {
    const homeFrom = document.getElementById('homeFrom');
    const homeTo = document.getElementById('homeTo');
    
    if (homeChoicesFrom) { homeChoicesFrom.destroy(); homeChoicesFrom = null; }
    if (homeChoicesTo) { homeChoicesTo.destroy(); homeChoicesTo = null; }

    if (homeFrom) homeFrom.innerHTML = '<option value="" disabled selected>Loading...</option>';
    if (homeTo) homeTo.innerHTML = '<option value="" disabled selected>Loading...</option>';

    let apiCities = [];
    try {
        apiCities = await API.getCities(activeCategory);
    } catch (error) {
        console.error('Failed to fetch cities data:', error);
    }

    if (activeCategory === 'trains') {
        if (homeFrom) homeFrom.innerHTML = '<option value="" disabled selected>Select Source Station</option>';
        if (homeTo) homeTo.innerHTML = '<option value="" disabled selected>Select Destination</option>';
    } else {
        if (homeFrom) homeFrom.innerHTML = '<option value="" disabled selected>Select Origin</option>';
        if (homeTo) homeTo.innerHTML = '<option value="" disabled selected>Select Destination</option>';
    }

    apiCities.forEach(item => {
        let locationText = item.location || item.airport || '';
        if (activeCategory === 'trains' && locationText.toLowerCase().includes('airport')) locationText = `${item.city.replace(/ Station$/i, '')} Railway Station`;
        if (activeCategory === 'buses' && locationText.toLowerCase().includes('airport')) locationText = `${item.city.replace(/ Station$/i, '')} Bus Stand`;
        
        const text = locationText ? `${item.city} (${item.code}) - ${locationText}` : `${item.city} (${item.code})`;
        if (homeFrom) homeFrom.add(new Option(text, item.code));
        if (homeTo) homeTo.add(new Option(text, item.code));
    });

    if (window.Choices) {
        if (homeFrom) homeChoicesFrom = new Choices(homeFrom, { searchEnabled: true, itemSelectText: '' });
        if (homeTo) homeChoicesTo = new Choices(homeTo, { searchEnabled: true, itemSelectText: '' });
    }
}

function initHomeSearch() {
    document.querySelectorAll('[data-category]').forEach(button => {
        button.addEventListener('click', () => {
            activeCategory = button.dataset.category;
            document.querySelectorAll('[data-category]').forEach(item => item.classList.remove('active'));
            button.classList.add('active');
            document.getElementById('homeSearchTitle').textContent = `Search ${activeCategory}`;
            
            // Toggle return date visibility based on category
            const returnCol = document.getElementById('homeReturnCol');
            if (returnCol) {
                returnCol.style.display = ['flights', 'buses', 'trains', 'hotels'].includes(activeCategory) ? 'block' : 'none';
            }
            
            // Dynamic UI adjustments
            const toContainer = document.getElementById('homeTo')?.closest('div[class*="col-"]');
            const fromLabel = document.querySelector('label[for="homeFrom"]');
            const toLabel = document.querySelector('label[for="homeTo"]');
            const dateLabel = document.querySelector('label[for="homeDate"]');
            const returnDateLabel = document.querySelector('label[for="homeReturnDate"]');
            const travelersLabel = document.querySelector('label[for="homeTravelers"]');
            const trainClassCol = document.getElementById('homeTrainClassCol');
            const themeCol = document.getElementById('homeThemeCol');

            if (trainClassCol) {
                trainClassCol.style.display = activeCategory === 'trains' ? 'block' : 'none';
            }
            
            if (themeCol) {
                themeCol.style.display = activeCategory === 'packages' ? 'block' : 'none';
            }

            if (activeCategory === 'hotels') {
                if (toContainer) toContainer.style.display = 'none';
                if (fromLabel) fromLabel.innerHTML = 'Choose City';
                if (dateLabel) dateLabel.innerHTML = 'Check-in';
                if (returnDateLabel) returnDateLabel.innerHTML = 'Check-out';
                if (travelersLabel) travelersLabel.innerHTML = 'Rooms/Guests';
            } else if (activeCategory === 'packages') {
                if (toContainer) toContainer.style.display = 'none';
                if (fromLabel) fromLabel.innerHTML = 'Destination';
                if (dateLabel) dateLabel.innerHTML = 'Travel Date';
                if (returnDateLabel) returnDateLabel.innerHTML = 'Return Date';
                if (travelersLabel) travelersLabel.innerHTML = 'Travelers';
            } else if (activeCategory === 'flights') {
                if (toContainer) toContainer.style.display = 'block';
                if (fromLabel) fromLabel.innerHTML = 'From City';
                if (toLabel) toLabel.innerHTML = 'To City';
                if (dateLabel) dateLabel.innerHTML = 'Date of Travel';
                if (returnDateLabel) returnDateLabel.innerHTML = 'Return Date <small class="text-muted">(Optional)</small>';
                if (travelersLabel) travelersLabel.innerHTML = 'Travelers';
            } else if (activeCategory === 'trains') {
                if (toContainer) toContainer.style.display = 'block';
                if (fromLabel) fromLabel.innerHTML = 'Source Station';
                if (toLabel) toLabel.innerHTML = 'Destination';
                if (dateLabel) dateLabel.innerHTML = 'Date';
                if (returnDateLabel) returnDateLabel.innerHTML = 'Return Date <small class="text-muted">(Optional)</small>';
                if (travelersLabel) travelersLabel.innerHTML = 'Passengers';
            } else if (activeCategory === 'buses') {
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

            loadHomeCities();
        });
    });

    // Trip type toggle logic
    document.querySelectorAll('.trip-type [data-trip]').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.trip-type [data-trip]').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const hidden = document.getElementById('homeTripType');
            if (hidden) hidden.value = btn.dataset.trip || 'oneway';

            // If round-trip selected, ensure return date is visible and required
            const returnCol = document.getElementById('homeReturnCol');
            const returnDate = document.getElementById('homeReturnDate');
            if (btn.dataset.trip === 'return') {
                if (returnCol) returnCol.style.display = 'block';
                if (returnDate) returnDate.required = false;
            } else {
                // For one-way and multi-city, keep return optional/hide for multi
                if (returnCol) returnCol.style.display = btn.dataset.trip === 'multi' ? 'none' : 'block';
                if (returnDate) returnDate.required = false;
            }
        });
    });

    const today = new Date().toISOString().split('T')[0];
    const homeDate = document.getElementById('homeDate');
    const homeReturnDate = document.getElementById('homeReturnDate');
    
    if (homeDate) {
        homeDate.min = today;
        if (homeReturnDate) {
            homeReturnDate.min = homeDate.value || today;
        }
        homeDate.addEventListener('change', (e) => {
            if (homeReturnDate) {
                homeReturnDate.min = e.target.value;
                if (homeReturnDate.value && homeReturnDate.value < e.target.value) {
                    homeReturnDate.value = e.target.value; // Reset if return is before new depart
                }
            }
        });
    } else if (homeReturnDate) {
        homeReturnDate.min = today;
    }

    document.getElementById('homeSearchForm')?.addEventListener('submit', event => {
        event.preventDefault();
        const from = document.getElementById('homeFrom').value;
        const to = document.getElementById('homeTo')?.value || '';
        const date = document.getElementById('homeDate').value;
        const returnDate = document.getElementById('homeReturnDate')?.value || '';
        const travelers = document.getElementById('homeTravelers')?.value || '1';
        const maxPrice = document.getElementById('homeMaxPrice')?.value || '';
        const trainClass = document.getElementById('homeTrainClass')?.value || '';
        const theme = document.getElementById('homeTheme')?.value || '';
        const params = new URLSearchParams({ type: activeCategory, from, to, date });
        if (returnDate) params.append('returnDate', returnDate);
        if (travelers) params.append('travelers', travelers);
        if (maxPrice) params.append('maxPrice', maxPrice);
        if (activeCategory === 'trains' && trainClass) params.append('trainClass', trainClass);
        if (activeCategory === 'packages' && theme) params.append('theme', theme);
        window.location.href = `/pages/search.html?${params.toString()}`;
    });
}

document.addEventListener('DOMContentLoaded', () => { initHomeSearch(); loadHomeCities(); });
