/**
 * Shadow Monarch System — API Utility
 * Handles communication with the Agent-X Backend
 */

const API_BASE_URL = 'http://localhost:4000/api';

const api = {
    async request(endpoint, options = {}) {
        const token = localStorage.getItem('access_token');
        const headers = {
            'Content-Type': 'application/json',
            ...options.headers,
        };

        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            ...options,
            headers,
        });

        if (response.status === 401) {
            // Potential token expiration
            localStorage.removeItem('access_token');
            localStorage.removeItem('user');
            
            // Redirect to login if not already there, with a reason to prevent loops
            if (!window.location.pathname.includes('login.html')) {
                window.location.href = 'login.html?reason=expired';
            }
        }

        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.message || data.error || 'API Request Failed');
        }
        return data;
    },

    auth: {
        async loginWithPuter(payload) {
            const data = await api.request('/auth/puter', {
                method: 'POST',
                body: JSON.stringify(payload),
            });
            localStorage.setItem('access_token', data.accessToken);
            localStorage.setItem('user', JSON.stringify(data.user));
            return data;
        },
        async loginWithAlgorand(payload) {
            const data = await api.request('/auth/algorand', {
                method: 'POST',
                body: JSON.stringify(payload),
            });
            localStorage.setItem('access_token', data.accessToken);
            localStorage.setItem('user', JSON.stringify(data.user));
            return data;
        },
        async getMe() {
            return await api.request('/auth/me');
        },
        logout() {
            localStorage.removeItem('access_token');
            localStorage.removeItem('user');
            window.location.href = 'login.html?reason=logout';
        }
    },

    dashboard: {
        async getProfile() {
            return await api.request('/dashboard/profile');
        },
        async getFinance(address = '') {
            return await api.request(`/dashboard/finance${address ? `?address=${address}` : ''}`);
        },
        async getOverview() {
            return await api.request('/dashboard/overview');
        }
    }
};

window.SysteApi = api;
