const API = {
    baseUrl: '/api',

    get token() {
        const modernToken = localStorage.getItem('jaldi_token');
        if (modernToken) return modernToken;

        try {
            const legacyUser = JSON.parse(localStorage.getItem('user'));
            return legacyUser?.token || null;
        } catch (error) {
            return null;
        }
    },

    get user() {
        try {
            return JSON.parse(localStorage.getItem('jaldi_user')) || JSON.parse(localStorage.getItem('user'));
        } catch (error) {
            try {
                return JSON.parse(localStorage.getItem('user'));
            } catch (legacyError) {
                return null;
            }
        }
    },

    setSession({ token, user }) {
        localStorage.setItem('jaldi_token', token);
        localStorage.setItem('jaldi_user', JSON.stringify(user));
    },

    clearSession() {
        localStorage.removeItem('jaldi_token');
        localStorage.removeItem('jaldi_user');
        localStorage.removeItem('user');
    },

    async request(path, options = {}) {
        const headers = {
            'Content-Type': 'application/json',
            ...(options.headers || {})
        };

        if (this.token) {
            headers.Authorization = `Bearer ${this.token}`;
        }

        const response = await fetch(`${this.baseUrl}${path}`, {
            ...options,
            headers
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            // Auto-logout user if token is expired or invalid
            if (response.status === 401) {
                this.clearSession();
                if (window.location.pathname.includes('/pages/dashboard.html') || window.location.pathname.includes('/pages/admin.html')) {
                    window.location.href = '/pages/login.html';
                } else if (typeof updateNavState === 'function') {
                    updateNavState(); // Updates UI to Guest mode immediately
                }
            }

            throw new Error(data.message || 'Request failed');
        }

        return data;
    },

    citiesCache: null,
    citiesCacheKey: 'jalditrip_locations_cache_v8',
    _citiesPromise: null, // Prevents race conditions on simultaneous calls
    async getCities(type) {
        if (this.citiesCache) return this.citiesCache[type] || [];
        
        const stored = sessionStorage.getItem(this.citiesCacheKey);
        if (stored) {
            try {
                this.citiesCache = JSON.parse(stored);
                return this.citiesCache[type] || [];
            } catch (e) { sessionStorage.removeItem(this.citiesCacheKey); }
        }
        
        if (!this._citiesPromise) {
            this._citiesPromise = this.request('/search/cities?all=true')
                .then(data => {
                    this.citiesCache = data;
                    sessionStorage.setItem(this.citiesCacheKey, JSON.stringify(data));
                    this._citiesPromise = null;
                    return data;
                })
                .catch(e => {
                    console.error('Failed to fetch cities:', e);
                    this._citiesPromise = null;
                    return {};
                });
        }
        
        const data = await this._citiesPromise;
        return data[type] || [];
    }
};

function formatMoney(amount) {
    return `INR ${Number(amount || 0).toLocaleString('en-IN')}`;
}

function requireLogin() {
    if (!API.token) {
        localStorage.setItem('jaldi_return_url', window.location.href);
        window.location.href = '/pages/login.html';
        return false;
    }
    return true;
}

function updateNavState() {
    const user = API.user;
    document.querySelectorAll('[data-auth-name]').forEach(el => {
        el.textContent = user ? user.fullName : 'Guest';
    });
    // Set actual first letter of the logged-in user
    document.querySelectorAll('#navProfileInitial, #profileInitial').forEach(el => {
        if (user && user.fullName) {
            el.textContent = user.fullName.charAt(0).toUpperCase();
            el.title = user.fullName; // Hover karne par user ka full name dikhayega
        }
    });
    document.querySelectorAll('[data-guest-only]').forEach(el => {
        el.classList.toggle('hidden', Boolean(user));
    });
    document.querySelectorAll('[data-user-only]').forEach(el => {
        el.classList.toggle('hidden', !user);
    });
    document.querySelectorAll('[data-admin-only]').forEach(el => {
        el.classList.toggle('hidden', user?.role !== 'admin');
    });
}

document.addEventListener('DOMContentLoaded', () => {
    updateNavState();

    const handleLogout = (e) => {
        if (e) e.preventDefault();
        API.clearSession();
        window.location.href = '/';
    };

    document.getElementById('logoutBtn')?.addEventListener('click', handleLogout);
    document.getElementById('navLogoutBtn')?.addEventListener('click', handleLogout);
});

function debounce(fn, delay = 300) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
}
