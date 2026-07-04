// Main Application Controller
document.addEventListener('DOMContentLoaded', () => {
    const loginScreen = document.getElementById('login-screen');
    const dashboard = document.getElementById('dashboard');
    const loginForm = document.getElementById('login-form');
    const loginError = document.getElementById('login-error');
    const logoutBtn = document.getElementById('logout-btn');
    const periodFilter = document.getElementById('period-filter');
    const sidebar = document.getElementById('sidebar');
    const menuToggle = document.getElementById('menu-toggle');
    const sidebarClose = document.getElementById('sidebar-close');

    let currentSection = 'overview';
    let socket = null;

    // Create overlay element for sidebar
    const overlay = document.createElement('div');
    overlay.className = 'sidebar-overlay';
    overlay.id = 'sidebar-overlay';
    document.body.appendChild(overlay);

    // Sidebar toggle functions
    function openSidebar() {
        sidebar.classList.add('open');
        overlay.classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    function closeSidebar() {
        sidebar.classList.remove('open');
        overlay.classList.remove('active');
        document.body.style.overflow = '';
    }

    function isMobileView() {
        return window.innerWidth <= 1024;
    }

    menuToggle.addEventListener('click', () => {
        if (sidebar.classList.contains('open')) {
            closeSidebar();
        } else {
            openSidebar();
        }
    });

    sidebarClose.addEventListener('click', closeSidebar);
    overlay.addEventListener('click', closeSidebar);

    // Close sidebar on resize to desktop
    window.addEventListener('resize', () => {
        if (!isMobileView()) {
            closeSidebar();
        }
    });

    // Check if already logged in
    if (api.getToken()) {
        showDashboard();
    }

    // User select dropdown - auto-fill credentials
    const userSelect = document.getElementById('user-select');
    userSelect.addEventListener('change', () => {
        const val = userSelect.value;
        if (val) {
            const [email, password] = val.split('|');
            document.getElementById('login-email').value = email;
            document.getElementById('login-password').value = password;
        }
    });

    // Login Handler
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        loginError.textContent = '';

        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;

        try {
            const result = await api.login(email, password);
            if (result && result.token) {
                document.getElementById('user-name').textContent = result.user.name;
                showDashboard();
            }
        } catch (error) {
            loginError.textContent = error.message || 'Login failed. Please try again.';
        }
    });

    // Logout
    logoutBtn.addEventListener('click', () => {
        api.clearToken();
        dashboard.style.display = 'none';
        loginScreen.style.display = 'flex';
        if (socket) socket.disconnect();
    });

    // Navigation
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const section = item.dataset.section;
            switchSection(section);
            // Close sidebar on mobile after navigation
            if (isMobileView()) {
                closeSidebar();
            }
        });
    });

    // Period Filter
    periodFilter.addEventListener('change', () => {
        loadSectionData(currentSection);
    });

    function showDashboard() {
        loginScreen.style.display = 'none';
        dashboard.style.display = 'block';
        connectWebSocket();
        loadSectionData('overview');
    }

    function switchSection(section) {
        currentSection = section;
        // Update nav
        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
        document.querySelector(`[data-section="${section}"]`).classList.add('active');
        // Update content
        document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
        document.getElementById(`section-${section}`).classList.add('active');
        // Update title
        const titles = {
            overview: 'Dashboard Overview',
            sales: 'Sales Analytics',
            'ai-insights': 'AI-Powered Insights',
            'product-ai': 'Product AI Insights',
            predictions: 'Revenue Predictions',
            products: 'Product Catalog',
            anomalies: 'Anomaly Detection',
        };
        document.getElementById('page-title').textContent = titles[section] || 'Dashboard';
        loadSectionData(section);
    }

    async function loadSectionData(section) {
        const period = periodFilter.value;

        switch (section) {
            case 'overview':
                await loadOverview(period);
                break;
            case 'sales':
                await loadSales(period);
                break;
            case 'ai-insights':
                await loadInsights();
                break;
            case 'product-ai':
                await loadProductAI(period);
                break;
            case 'predictions':
                await loadPredictions();
                break;
            case 'products':
                await loadProducts();
                break;
            case 'anomalies':
                await loadAnomalies();
                break;
        }
    }

    async function loadOverview(period) {
        try {
            const [kpis, salesData, revenueData, summary] = await Promise.all([
                api.getKPIs(),
                api.getSalesData(period),
                api.getRevenue(period),
                api.getSummary(),
            ]);

            // Cache data for email sharing
            cachedKPIs = kpis || [];
            cachedInsights = summary ? summary.summary : '';

            // Render KPIs
            renderKPIs(kpis);

            // AI Summary
            if (summary) {
                document.getElementById('ai-summary').textContent = summary.summary;
                document.getElementById('ai-summary-time').textContent = 
                    `Generated: ${new Date(summary.generatedAt).toLocaleString()}`;
            }

            // Generate Recommendations based on data analysis
            generateRecommendations(kpis, revenueData, salesData);

            // Charts
            if (salesData && salesData.data) {
                createRevenueChart('revenue-chart', salesData.data);
            }
            if (revenueData) {
                createCategoryChart('category-chart', revenueData.byCategory);
                createBarChart('region-chart', revenueData.byRegion, '_id', 'revenue', 'Regional Revenue');
                createCategoryChart('channel-chart', revenueData.byChannel);
            }
        } catch (error) {
            console.error('Error loading overview:', error);
        }
    }

    async function loadSales(period) {
        try {
            const salesData = await api.getSalesData(period);
            if (salesData && salesData.data) {
                createDailySalesChart('daily-sales-chart', salesData.data);

                // Orders vs Revenue
                destroyChart('orders-revenue-chart');
                const ctx1 = document.getElementById('orders-revenue-chart');
                if (ctx1) {
                    charts['orders-revenue-chart'] = new Chart(ctx1, {
                        type: 'line',
                        data: {
                            labels: salesData.data.map(d => d._id),
                            datasets: [{
                                label: 'Orders',
                                data: salesData.data.map(d => d.orderCount),
                                borderColor: chartColors.warning,
                                yAxisID: 'y1',
                                tension: 0.3,
                            }, {
                                label: 'Revenue (₹)',
                                data: salesData.data.map(d => d.totalRevenue),
                                borderColor: chartColors.primary,
                                yAxisID: 'y',
                                tension: 0.3,
                            }],
                        },
                        options: {
                            responsive: true,
                            scales: {
                                y: { position: 'left', ticks: { callback: formatChartINR } },
                                y1: { position: 'right', grid: { drawOnChartArea: false } },
                                x: { ticks: { maxTicksLimit: 10 } },
                            },
                        },
                    });
                }

                // Profit chart
                destroyChart('profit-chart');
                const ctx2 = document.getElementById('profit-chart');
                if (ctx2) {
                    charts['profit-chart'] = new Chart(ctx2, {
                        type: 'line',
                        data: {
                            labels: salesData.data.map(d => d._id),
                            datasets: [{
                                label: 'Profit (₹)',
                                data: salesData.data.map(d => d.totalProfit),
                                borderColor: chartColors.success,
                                backgroundColor: 'rgba(16,185,129,0.1)',
                                fill: true,
                                tension: 0.4,
                            }],
                        },
                        options: {
                            responsive: true,
                            scales: {
                                y: { ticks: { callback: formatChartINR } },
                                x: { ticks: { maxTicksLimit: 10 } },
                            },
                        },
                    });
                }
            }
        } catch (error) {
            console.error('Error loading sales:', error);
        }
    }

    async function loadInsights() {
        try {
            const trends = await api.getTrends();
            if (trends) {
                // Render insights list
                const container = document.getElementById('insights-list');
                if (trends.insights && trends.insights.length) {
                    container.innerHTML = trends.insights
                        .map(insight => `<div class="insight-item">💡 ${insight}</div>`)
                        .join('');
                }

                // Category chart
                if (trends.categoryPerformance) {
                    createBarChart('insights-category-chart', trends.categoryPerformance, '_id', 'totalRevenue', 'Revenue by Category');
                }

                // Growth chart from monthly
                if (trends.monthlyTrends && trends.monthlyTrends.length) {
                    destroyChart('growth-chart');
                    const ctx = document.getElementById('growth-chart');
                    if (ctx) {
                        charts['growth-chart'] = new Chart(ctx, {
                            type: 'bar',
                            data: {
                                labels: trends.monthlyTrends.map(m => `${m._id.month}/${m._id.year}`),
                                datasets: [{
                                    label: 'Monthly Revenue',
                                    data: trends.monthlyTrends.map(m => m.revenue),
                                    backgroundColor: chartColors.primary,
                                    borderRadius: 6,
                                }, {
                                    label: 'Monthly Profit',
                                    data: trends.monthlyTrends.map(m => m.profit),
                                    backgroundColor: chartColors.success,
                                    borderRadius: 6,
                                }],
                            },
                            options: {
                                responsive: true,
                                scales: {
                                    y: { ticks: { callback: formatChartINR } },
                                },
                            },
                        });
                    }
                }
            }
        } catch (error) {
            console.error('Error loading insights:', error);
        }
    }

    async function loadProductAI(period) {
        try {
            const data = await api.getProductInsights(period);
            if (!data) return;

            renderProductAISummary(data);
            renderProductAICharts(data.products || []);
            renderProductAIRecommendations(data.products || []);
        } catch (error) {
            console.error('Error loading product AI insights:', error);
            const grid = document.getElementById('product-ai-grid');
            if (grid) {
                grid.innerHTML = '<p class="error-text">Failed to load product-wise AI insights. Please try again.</p>';
            }
        }
    }

    function renderProductAISummary(data) {
        const container = document.getElementById('product-ai-summary');
        const meta = document.getElementById('product-ai-meta');
        const ollamaSummary = document.getElementById('product-ai-ollama-summary');
        if (!container) return;

        const summary = data.summary || {};
        const ai = data.ai || {};
        const top = summary.topRevenueProduct;
        const growth = summary.fastestGrowingProduct;
        const margin = summary.marginLeader;

        if (meta) {
            const aiLabel = ai.structuredFromOllama
                ? `Ollama ${ai.model || ''}`
                : ai.usedOllama
                    ? `Ollama narrative · fallback cards`
                    : 'Fallback';
            meta.innerHTML = `
                <span>Period: Last ${data.periodDays || periodFilter.value} days</span>
                <span>AI: ${aiLabel}</span>
                <span>Generated: ${new Date(data.generatedAt).toLocaleString()}</span>
            `;
        }

        container.innerHTML = `
            <div class="product-ai-summary-card">
                <span>Portfolio Revenue</span>
                <strong>₹${formatINR(summary.totalRevenue || 0)}</strong>
                <small>${summary.activeProducts || 0}/${summary.totalProducts || 0} products active</small>
            </div>
            <div class="product-ai-summary-card">
                <span>Revenue Leader</span>
                <strong>${top ? top.product : 'N/A'}</strong>
                <small>${top ? `₹${formatINR(top.revenue)} · ${top.revenueShare}% share` : 'No product data'}</small>
            </div>
            <div class="product-ai-summary-card">
                <span>Fastest Growth</span>
                <strong>${growth ? growth.product : 'N/A'}</strong>
                <small>${growth ? `${formatSignedPercent(growth.growthPercent)} vs previous period` : 'Needs previous period data'}</small>
            </div>
            <div class="product-ai-summary-card">
                <span>Margin Leader</span>
                <strong>${margin ? margin.product : 'N/A'}</strong>
                <small>${margin ? `${margin.profitMargin}% profit margin` : 'No margin data'}</small>
            </div>
        `;

        if (ollamaSummary) {
            ollamaSummary.textContent = ai.portfolioSummary || '';
            ollamaSummary.style.display = ai.portfolioSummary ? 'block' : 'none';
        }
    }

    function renderProductAICharts(products) {
        const activeProducts = products.filter(product => product.orders > 0);
        const topRevenueProducts = activeProducts.slice(0, 10);

        createBarChart('product-ai-revenue-chart', topRevenueProducts, 'product', 'revenue', 'Revenue by Product');
        createProductMarginChart('product-ai-margin-chart', topRevenueProducts);
    }

    function createProductMarginChart(canvasId, products) {
        destroyChart(canvasId);
        const ctx = document.getElementById(canvasId);
        if (!ctx) return;

        charts[canvasId] = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: products.map(product => product.product),
                datasets: [{
                    label: 'Profit Margin %',
                    data: products.map(product => product.profitMargin),
                    backgroundColor: products.map(product => {
                        if (product.risk === 'high') return chartColors.danger;
                        if (product.risk === 'medium') return chartColors.warning;
                        return chartColors.success;
                    }),
                    borderRadius: 6,
                }],
            },
            options: {
                responsive: true,
                plugins: { legend: { display: false } },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: { callback: value => `${value}%` },
                    },
                },
            },
        });
    }

    function renderProductAIRecommendations(products) {
        const container = document.getElementById('product-ai-grid');
        if (!container) return;

        if (!products.length) {
            container.innerHTML = '<p>No product insight data found.</p>';
            return;
        }

        container.innerHTML = products.map(product => `
            <div class="product-ai-card">
                <div class="product-ai-card-header">
                    <div>
                        <h4>${product.product}</h4>
                        <span class="product-category-tag">${product.category}</span>
                    </div>
                    <span class="risk-badge ${product.risk}">${product.risk}</span>
                </div>
                <p class="product-ai-insight">${product.insight}</p>
                <div class="product-ai-metrics">
                    <div class="product-ai-metric">
                        <span>Revenue</span>
                        <strong>₹${formatINR(product.revenue)}</strong>
                    </div>
                    <div class="product-ai-metric">
                        <span>Growth</span>
                        <strong class="${product.growthPercent >= 0 ? 'metric-up' : 'metric-down'}">${formatSignedPercent(product.growthPercent)}</strong>
                    </div>
                    <div class="product-ai-metric">
                        <span>Margin</span>
                        <strong>${product.profitMargin}%</strong>
                    </div>
                    <div class="product-ai-metric">
                        <span>Orders</span>
                        <strong>${product.orders}</strong>
                    </div>
                </div>
                <div class="product-ai-recommendation">${product.recommendation}</div>
                <div class="product-ai-source">${product.insightSource === 'ollama' ? 'Ollama insight' : 'Fallback insight'}</div>
            </div>
        `).join('');
    }

    async function loadPredictions() {
        try {
            const data = await api.getPredictions();
            if (data && data.predictions) {
                // Meta info
                const meta = document.getElementById('prediction-meta');
                meta.innerHTML = `
                    <span>Model: ${data.model || 'AI Forecast'}</span>
                    <span>Data Points: ${data.trainingDataPoints || 'N/A'}</span>
                    <span>R² Score: ${data.r2Score || 'N/A'}</span>
                    <span>Trend: ${data.trend || 'N/A'}</span>
                `;

                // Chart
                createPredictionChart('prediction-chart', data.predictions);

                // Table
                const tbody = document.querySelector('#prediction-table tbody');
                tbody.innerHTML = data.predictions.map(p => `
                    <tr>
                        <td>${p.date}</td>
                        <td>₹${p.predictedRevenue.toLocaleString('en-IN')}</td>
                        <td>${(p.confidence * 100).toFixed(1)}%</td>
                        <td>₹${(p.lowerBound || 0).toLocaleString('en-IN')} - ₹${(p.upperBound || 0).toLocaleString('en-IN')}</td>
                    </tr>
                `).join('');
            }
        } catch (error) {
            console.error('Error loading predictions:', error);
        }
    }

    async function loadAnomalies() {
        try {
            const data = await api.getAnomalies();
            if (data) {
                // Stats
                const stats = document.getElementById('anomaly-stats');
                stats.innerHTML = `
                    <span>Total Data Points: ${data.totalDataPoints || 'N/A'}</span>
                    <span>Anomalies Found: ${data.anomalyCount || (data.anomalies ? data.anomalies.length : 0)}</span>
                    <span>Detection Model: ${data.model || 'Statistical'}</span>
                    <span>Anomaly Rate: ${data.anomalyRate || 'N/A'}%</span>
                `;

                // Anomaly list
                const container = document.getElementById('anomaly-list');
                if (data.anomalies && data.anomalies.length) {
                    container.innerHTML = data.anomalies.map(a => `
                        <div class="anomaly-item ${a.severity}">
                            <div class="anomaly-header">
                                <strong>${a.type === 'spike' ? '📈' : '📉'} ${a.date}</strong>
                                <span class="anomaly-badge ${a.severity}">${a.severity}</span>
                            </div>
                            <p>${a.description || `Revenue: ₹${(a.revenue || a.value || 0).toLocaleString('en-IN')} | Expected: ₹${(a.expectedRevenue || a.expected || 0).toLocaleString('en-IN')} | Deviation: ${a.deviation}σ`}</p>
                        </div>
                    `).join('');
                } else {
                    container.innerHTML = '<p style="padding:20px;color:#64748b;">No anomalies detected in the current period. ✅</p>';
                }
            }
        } catch (error) {
            console.error('Error loading anomalies:', error);
        }
    }

    function renderKPIs(kpis) {
        const container = document.getElementById('kpi-cards');
        if (!kpis || !kpis.length) return;

        container.innerHTML = kpis.map(kpi => {
            const icon = kpi.trend === 'up' ? '↑' : '↓';
            const formattedValue = kpi.unit === '\u20B9'
                ? '\u20B9' + formatINR(kpi.value)
                : Number(kpi.value).toLocaleString('en-IN');
            return `
                <div class="kpi-card">
                    <h4>${kpi.name}</h4>
                    <div class="kpi-value">${formattedValue}</div>
                    <div class="kpi-change ${kpi.trend}">
                        ${icon} ${Math.abs(kpi.change)}% vs last period
                    </div>
                </div>
            `;
        }).join('');
    }

    // Format number in Indian Rupee style (e.g., 12,34,567)
    function formatINR(num) {
        num = Number(num);
        if (num >= 10000000) return (num / 10000000).toFixed(2) + ' Cr';
        if (num >= 100000) return (num / 100000).toFixed(2) + ' L';
        return num.toLocaleString('en-IN');
    }

    function formatSignedPercent(num) {
        const value = Number(num) || 0;
        return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
    }

    // Generate actionable recommendations based on analysis
    function generateRecommendations(kpis, revenueData, salesData) {
        const container = document.getElementById('recommendations-list');
        if (!container) return;

        const recommendations = [];

        // Analyze KPI trends
        if (kpis && kpis.length) {
            const revenueKPI = kpis.find(k => k.name === 'Total Revenue');
            const profitKPI = kpis.find(k => k.name === 'Net Profit');
            const ordersKPI = kpis.find(k => k.name === 'Total Orders');
            const aovKPI = kpis.find(k => k.name === 'Avg Order Value');

            if (revenueKPI && revenueKPI.trend === 'down') {
                recommendations.push({
                    icon: '\uD83D\uDCC9',
                    title: 'Revenue Declining',
                    text: `Revenue dropped by ${Math.abs(revenueKPI.change)}%. Consider launching promotional campaigns or bundle offers to boost sales.`,
                    priority: 'high'
                });
            } else if (revenueKPI && parseFloat(revenueKPI.change) > 15) {
                recommendations.push({
                    icon: '\uD83D\uDE80',
                    title: 'Strong Revenue Growth',
                    text: `Revenue grew ${revenueKPI.change}% \u2014 excellent momentum! Invest in scaling top-performing products.`,
                    priority: 'success'
                });
            }

            if (profitKPI && revenueKPI) {
                const profitMargin = (profitKPI.value / revenueKPI.value) * 100;
                if (profitMargin < 20) {
                    recommendations.push({
                        icon: '\u26A0\uFE0F',
                        title: 'Low Profit Margin',
                        text: `Profit margin is ${profitMargin.toFixed(1)}%. Review pricing strategy and reduce operational costs to improve margins.`,
                        priority: 'warning'
                    });
                }
            }

            if (ordersKPI && ordersKPI.trend === 'down') {
                recommendations.push({
                    icon: '\uD83D\uDED2',
                    title: 'Order Volume Decreasing',
                    text: `Orders fell ${Math.abs(ordersKPI.change)}%. Increase marketing spend on high-converting channels.`,
                    priority: 'high'
                });
            }

            if (aovKPI && aovKPI.trend === 'up' && parseFloat(aovKPI.change) > 5) {
                recommendations.push({
                    icon: '\uD83D\uDCB0',
                    title: 'Rising Average Order Value',
                    text: `AOV increased by ${aovKPI.change}% to \u20B9${formatINR(aovKPI.value)}. Upselling strategies are working \u2014 continue expanding premium offerings.`,
                    priority: 'success'
                });
            }
        }

        // Analyze regional performance
        if (revenueData && revenueData.byRegion && revenueData.byRegion.length > 1) {
            const topRegion = revenueData.byRegion[0];
            const bottomRegion = revenueData.byRegion[revenueData.byRegion.length - 1];
            if (topRegion && bottomRegion) {
                recommendations.push({
                    icon: '\uD83D\uDDFA\uFE0F',
                    title: `Focus on ${bottomRegion._id} Region`,
                    text: `${bottomRegion._id} has the lowest revenue (\u20B9${formatINR(bottomRegion.revenue)}). Replicate ${topRegion._id}'s strategies there to unlock growth.`,
                    priority: 'info'
                });
            }
        }

        // Analyze category performance
        if (revenueData && revenueData.byCategory && revenueData.byCategory.length > 2) {
            const topCategory = revenueData.byCategory[0];
            recommendations.push({
                icon: '\uD83C\uDFC6',
                title: `Top Category: ${topCategory._id}`,
                text: `${topCategory._id} leads with \u20B9${formatINR(topCategory.revenue)} revenue. Expand product range in this category for maximum ROI.`,
                priority: 'success'
            });
        }

        // Sales velocity suggestion
        if (salesData && salesData.data && salesData.data.length > 7) {
            const recentDays = salesData.data.slice(-7);
            const olderDays = salesData.data.slice(-14, -7);
            const recentAvg = recentDays.reduce((s, d) => s + d.totalRevenue, 0) / recentDays.length;
            const olderAvg = olderDays.reduce((s, d) => s + d.totalRevenue, 0) / (olderDays.length || 1);
            if (recentAvg < olderAvg * 0.85) {
                recommendations.push({
                    icon: '\u23F0',
                    title: 'Sales Slowing Down',
                    text: `Last 7-day avg (\u20B9${formatINR(Math.round(recentAvg))}/day) is below prior week. Consider flash sales or targeted email campaigns.`,
                    priority: 'warning'
                });
            }
        }

        // Default recommendation if none triggered
        if (recommendations.length === 0) {
            recommendations.push({
                icon: '\u2705',
                title: 'Business On Track',
                text: 'All metrics are within healthy ranges. Continue monitoring and maintain current strategies.',
                priority: 'success'
            });
        }

        // Cache for email sharing
        cachedRecommendations = recommendations;

        // Render recommendations
        container.innerHTML = recommendations.map(rec => `
            <div class="recommendation-item">
                <div class="recommendation-icon">${rec.icon}</div>
                <div class="recommendation-text">
                    <strong>${rec.title}</strong>
                    <span>${rec.text}</span>
                </div>
            </div>
        `).join('');
    }

    // ===== Products Section =====
    let allProducts = [];

    async function loadProducts() {
        try {
            const products = await api.request('/products');
            allProducts = products;
            renderProducts(products);
            populateCategoryFilter(products);
        } catch (error) {
            document.getElementById('products-grid').innerHTML =
                '<p class="error-text">Failed to load products. Please try again.</p>';
        }
    }

    function renderProducts(products) {
        const container = document.getElementById('products-grid');
        if (!products || !products.length) {
            container.innerHTML = '<p>No products found.</p>';
            return;
        }

        container.innerHTML = products.map(p => `
            <div class="product-card" data-product-id="${p._id}">
                <div class="product-card-header">
                    <h4>${p.name}</h4>
                    <span class="product-badge ${p.status.toLowerCase().replace(' ', '-')}">${p.status}</span>
                </div>
                <span class="product-category-tag">${p.category}</span>
                <p class="product-description">${p.description}</p>
                <div class="product-price">₹${formatINR(p.basePrice)}</div>
                <div class="product-stats">
                    <span class="product-rating">⭐ ${p.rating.toFixed(1)}</span>
                    <span>👥 ${p.clientCount} clients</span>
                    <span>📋 ${p.licenseType}</span>
                    <span>☁️ ${p.deploymentType}</span>
                </div>
            </div>
        `).join('');

        // Add click handlers for product detail
        container.querySelectorAll('.product-card').forEach(card => {
            card.addEventListener('click', () => {
                const id = card.dataset.productId;
                const product = allProducts.find(p => p._id === id);
                if (product) showProductDetail(product);
            });
        });
    }

    function populateCategoryFilter(products) {
        const filter = document.getElementById('product-category-filter');
        const categories = [...new Set(products.map(p => p.category))].sort();
        filter.innerHTML = '<option value="">All Categories</option>' +
            categories.map(c => `<option value="${c}">${c}</option>`).join('');
    }

    function showProductDetail(product) {
        const modal = document.getElementById('product-modal');
        const body = document.getElementById('product-modal-body');

        const stats = product.salesStats || {};
        body.innerHTML = `
            <div class="product-detail-header">
                <h2>${product.name}</h2>
                <div class="product-detail-meta">
                    <span>📁 ${product.category}</span>
                    <span>☁️ ${product.deploymentType}</span>
                    <span>📋 ${product.licenseType}</span>
                    <span class="product-badge ${product.status.toLowerCase().replace(' ', '-')}">${product.status}</span>
                </div>
            </div>
            <p style="color:#475569;line-height:1.6;">${product.description}</p>

            <h4 style="margin:16px 0 8px;color:#1e293b;">Features</h4>
            <div class="product-features">
                ${(product.features || []).map(f => `<span class="feature-tag">${f}</span>`).join('')}
            </div>

            <h4 style="margin:16px 0 8px;color:#1e293b;">Tech Stack</h4>
            <div class="product-features">
                ${(product.techStack || []).map(t => `<span class="tech-tag">${t}</span>`).join('')}
            </div>

            <div class="product-detail-stats">
                <div class="product-stat-box">
                    <div class="stat-value">₹${formatINR(product.basePrice)}</div>
                    <div class="stat-label">Base Price</div>
                </div>
                <div class="product-stat-box">
                    <div class="stat-value">${product.clientCount}</div>
                    <div class="stat-label">Active Clients</div>
                </div>
                <div class="product-stat-box">
                    <div class="stat-value">⭐ ${product.rating.toFixed(1)}</div>
                    <div class="stat-label">Rating</div>
                </div>
                <div class="product-stat-box">
                    <div class="stat-value">₹${formatINR(stats.totalRevenue || 0)}</div>
                    <div class="stat-label">30-Day Revenue</div>
                </div>
                <div class="product-stat-box">
                    <div class="stat-value">${stats.totalOrders || 0}</div>
                    <div class="stat-label">30-Day Orders</div>
                </div>
                <div class="product-stat-box">
                    <div class="stat-value">${product.launchDate ? new Date(product.launchDate).getFullYear() : 'N/A'}</div>
                    <div class="stat-label">Launched</div>
                </div>
            </div>
        `;

        modal.style.display = 'flex';
    }

    // Product search & filter
    document.getElementById('product-search')?.addEventListener('input', (e) => {
        const query = e.target.value.toLowerCase();
        const category = document.getElementById('product-category-filter').value;
        const filtered = allProducts.filter(p =>
            (p.name.toLowerCase().includes(query) || p.description.toLowerCase().includes(query)) &&
            (!category || p.category === category)
        );
        renderProducts(filtered);
    });

    document.getElementById('product-category-filter')?.addEventListener('change', (e) => {
        const category = e.target.value;
        const query = (document.getElementById('product-search').value || '').toLowerCase();
        const filtered = allProducts.filter(p =>
            (!category || p.category === category) &&
            (p.name.toLowerCase().includes(query) || p.description.toLowerCase().includes(query))
        );
        renderProducts(filtered);
    });

    // Product modal close
    document.getElementById('product-modal-close')?.addEventListener('click', () => {
        document.getElementById('product-modal').style.display = 'none';
    });
    document.getElementById('product-modal')?.addEventListener('click', (e) => {
        if (e.target === e.currentTarget) e.currentTarget.style.display = 'none';
    });

    // ===== Email Sharing =====
    let cachedKPIs = [];
    let cachedInsights = '';
    let cachedRecommendations = [];

    // Store data for email sharing when loaded
    const originalLoadOverview = loadOverview;

    document.getElementById('btn-share-insights')?.addEventListener('click', () => {
        document.getElementById('email-modal').style.display = 'flex';
    });

    document.getElementById('btn-share-products')?.addEventListener('click', () => {
        const to = prompt('Enter recipient email address:');
        if (!to) return;
        shareProductReport(to);
    });

    document.getElementById('email-modal-close')?.addEventListener('click', () => {
        document.getElementById('email-modal').style.display = 'none';
    });
    document.getElementById('email-modal')?.addEventListener('click', (e) => {
        if (e.target === e.currentTarget) e.currentTarget.style.display = 'none';
    });

    document.getElementById('email-share-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const statusEl = document.getElementById('email-status');
        statusEl.textContent = 'Sending...';
        statusEl.className = 'email-status';

        const to = document.getElementById('share-email-to').value;
        const subject = document.getElementById('share-email-subject').value;
        const includeKPIs = document.getElementById('share-kpis').checked;
        const includeInsights = document.getElementById('share-ai-insights').checked;
        const includeRecs = document.getElementById('share-recommendations').checked;

        try {
            const payload = {
                to,
                subject,
                kpis: includeKPIs ? cachedKPIs : [],
                insights: includeInsights ? cachedInsights : '',
                recommendations: includeRecs ? cachedRecommendations : [],
            };

            const result = await api.request('/email/share-insights', {
                method: 'POST',
                body: JSON.stringify(payload),
            });

            statusEl.textContent = '✅ ' + result.message;
            statusEl.className = 'email-status success';
            setTimeout(() => {
                document.getElementById('email-modal').style.display = 'none';
                statusEl.textContent = '';
            }, 3000);
        } catch (error) {
            statusEl.textContent = '❌ ' + (error.message || 'Failed to send email');
            statusEl.className = 'email-status error';
        }
    });

    async function shareProductReport(to) {
        try {
            const result = await api.request('/email/share-product-report', {
                method: 'POST',
                body: JSON.stringify({ to, products: allProducts.slice(0, 20) }),
            });
            alert('✅ ' + result.message);
        } catch (error) {
            alert('❌ ' + (error.message || 'Failed to send product report'));
        }
    }

    function connectWebSocket() {
        try {
            socket = io(window.location.origin);
            socket.on('connect', () => {
                console.log('WebSocket connected');
                document.getElementById('realtime-indicator').style.background = '#10b981';
            });

            socket.on('realtime-update', (data) => {
                console.log('Real-time update:', data);
                // Refresh KPIs on real-time updates
                if (currentSection === 'overview') {
                    api.getKPIs().then(renderKPIs).catch(() => {});
                }
            });

            socket.on('disconnect', () => {
                document.getElementById('realtime-indicator').style.background = '#ef4444';
            });
        } catch (err) {
            console.log('WebSocket not available');
        }
    }
});
