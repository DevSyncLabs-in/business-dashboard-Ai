// API Service - handles all backend communication
const API_BASE = '/api';
let authToken = null;

const api = {
    setToken(token) {
        authToken = token;
        localStorage.setItem('dashboard_token', token);
    },

    getToken() {
        if (!authToken) {
            authToken = localStorage.getItem('dashboard_token');
        }
        return authToken;
    },

    clearToken() {
        authToken = null;
        localStorage.removeItem('dashboard_token');
    },

    async request(endpoint, options = {}) {
        const headers = {
            'Content-Type': 'application/json',
            ...options.headers,
        };

        if (this.getToken()) {
            headers['Authorization'] = `Bearer ${this.getToken()}`;
        }

        try {
            const response = await fetch(`${API_BASE}${endpoint}`, {
                ...options,
                cache: 'no-store',
                headers,
            });

            if (response.status === 401) {
                this.clearToken();
                window.location.reload();
                return null;
            }

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || 'Request failed');
            }
            return data;
        } catch (error) {
            console.error(`API Error [${endpoint}]:`, error.message);
            throw error;
        }
    },

    // Auth
    async login(email, password) {
        const data = await this.request('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
        });
        if (data && data.token) {
            this.setToken(data.token);
        }
        return data;
    },

    // Analytics
    async getSalesData(period = 30) {
        return this.request(`/analytics/sales?period=${period}`);
    },

    async getRevenue(period = 30) {
        return this.request(`/analytics/revenue?period=${period}`);
    },

    async getKPIs() {
        return this.request('/analytics/kpis');
    },

    async getCategories() {
        return this.request('/analytics/categories');
    },

    // AI Insights
    async getPredictions() {
        return this.request('/insights/predictions');
    },

    async getAnomalies() {
        return this.request('/insights/anomalies');
    },

    async getTrends() {
        return this.request('/insights/trends');
    },

    async getSummary() {
        return this.request('/insights/summary');
    },

    async getProductInsights(period = 30) {
        return this.request(`/insights/product-wise?period=${period}`);
    },

    async askInsight(question) {
        return this.request('/insights/llm/insight', {
            method: 'POST',
            body: JSON.stringify({ question }),
        });
    },
};
