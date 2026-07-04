// Chart management
const charts = {};

// Format value as Indian Rupees for chart axes
function formatChartINR(v) {
    if (v >= 10000000) return '\u20B9' + (v / 10000000).toFixed(1) + 'Cr';
    if (v >= 100000) return '\u20B9' + (v / 100000).toFixed(1) + 'L';
    if (v >= 1000) return '\u20B9' + (v / 1000).toFixed(0) + 'K';
    return '\u20B9' + v;
}

const chartColors = {
    primary: '#2563eb',
    success: '#10b981',
    warning: '#f59e0b',
    danger: '#ef4444',
    purple: '#8b5cf6',
    pink: '#ec4899',
    palette: ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'],
};

function destroyChart(id) {
    if (charts[id]) {
        charts[id].destroy();
        delete charts[id];
    }
}

function createRevenueChart(canvasId, data) {
    destroyChart(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    charts[canvasId] = new Chart(ctx, {
        type: 'line',
        data: {
            labels: data.map(d => d._id),
            datasets: [{
                label: 'Revenue (\u20B9)',
                data: data.map(d => d.totalRevenue),
                borderColor: chartColors.primary,
                backgroundColor: 'rgba(37, 99, 235, 0.1)',
                fill: true,
                tension: 0.4,
                pointRadius: 2,
            }, {
                label: 'Profit (\u20B9)',
                data: data.map(d => d.totalProfit),
                borderColor: chartColors.success,
                backgroundColor: 'rgba(16, 185, 129, 0.1)',
                fill: true,
                tension: 0.4,
                pointRadius: 2,
            }],
        },
        options: {
            responsive: true,
            plugins: { legend: { position: 'top' } },
            scales: {
                y: { beginAtZero: true, ticks: { callback: formatChartINR } },
                x: { ticks: { maxTicksLimit: 10 } },
            },
        },
    });
}

function createCategoryChart(canvasId, data) {
    destroyChart(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    charts[canvasId] = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: data.map(d => d._id),
            datasets: [{
                data: data.map(d => d.revenue || d.totalRevenue),
                backgroundColor: chartColors.palette,
                borderWidth: 2,
            }],
        },
        options: {
            responsive: true,
            plugins: {
                legend: { position: 'right', labels: { font: { size: 11 } } },
            },
        },
    });
}

function createBarChart(canvasId, data, labelKey, valueKey, label) {
    destroyChart(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    charts[canvasId] = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: data.map(d => d[labelKey]),
            datasets: [{
                label: label || 'Revenue (₹)',
                data: data.map(d => d[valueKey]),
                backgroundColor: chartColors.palette,
                borderRadius: 6,
            }],
        },
        options: {
            responsive: true,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, ticks: { callback: formatChartINR } },
            },
        },
    });
}

function createPredictionChart(canvasId, predictions) {
    destroyChart(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    charts[canvasId] = new Chart(ctx, {
        type: 'line',
        data: {
            labels: predictions.map(p => p.date),
            datasets: [{
                label: 'Predicted Revenue',
                data: predictions.map(p => p.predictedRevenue),
                borderColor: chartColors.purple,
                backgroundColor: 'rgba(139, 92, 246, 0.1)',
                fill: true,
                tension: 0.3,
                pointRadius: 5,
                pointBackgroundColor: chartColors.purple,
            }, {
                label: 'Upper Bound',
                data: predictions.map(p => p.upperBound),
                borderColor: 'rgba(139, 92, 246, 0.3)',
                borderDash: [5, 5],
                fill: false,
                pointRadius: 0,
            }, {
                label: 'Lower Bound',
                data: predictions.map(p => p.lowerBound),
                borderColor: 'rgba(139, 92, 246, 0.3)',
                borderDash: [5, 5],
                fill: '-1',
                backgroundColor: 'rgba(139, 92, 246, 0.05)',
                pointRadius: 0,
            }],
        },
        options: {
            responsive: true,
            plugins: { legend: { position: 'top' } },
            scales: {
                y: { beginAtZero: false, ticks: { callback: formatChartINR } },
            },
        },
    });
}

function createDailySalesChart(canvasId, data) {
    destroyChart(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    charts[canvasId] = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: data.map(d => d._id),
            datasets: [{
                label: 'Daily Revenue (\u20B9)',
                data: data.map(d => d.totalRevenue),
                backgroundColor: 'rgba(37, 99, 235, 0.7)',
                borderRadius: 4,
            }],
        },
        options: {
            responsive: true,
            plugins: { legend: { position: 'top' } },
            scales: {
                y: { beginAtZero: true, ticks: { callback: formatChartINR } },
                x: { ticks: { maxTicksLimit: 15 } },
            },
        },
    });
}
