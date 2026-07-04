// LLM Insights Module - TinyLlama via Ollama
// Handles LLM-powered insight generation buttons

function escapeHtml(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatInsightText(text) {
    return escapeHtml(text || 'No insight generated.').replace(/\n/g, '<br>');
}

function renderChatInsight(question, answer) {
    const content = document.getElementById('llm-insight-content');
    if (!content) return;

    const entry = document.createElement('div');
    entry.className = 'llm-chat-entry';
    entry.innerHTML = `
        <div class="llm-chat-role">You asked</div>
        <div class="llm-chat-question">${escapeHtml(question)}</div>
        <div class="llm-chat-role">AI insight</div>
        <div class="llm-chat-answer">${formatInsightText(answer)}</div>
    `;

    if (!content.dataset.chatMode) {
        content.innerHTML = '';
        content.dataset.chatMode = 'true';
    }

    content.prepend(entry);
}

async function generateLLMInsight() {
    const btn = document.getElementById('btn-generate-llm');
    const content = document.getElementById('llm-insight-content');
    const status = document.getElementById('llm-status');

    btn.disabled = true;
    btn.textContent = 'Generating...';
    content.textContent = 'Generating AI insight using TinyLlama model... This may take 15-30 seconds.';
    status.textContent = 'Model: TinyLlama (1.1B) | Status: Processing...';

    try {
        const token = localStorage.getItem('dashboard_token');
        const response = await fetch('/api/insights/llm/business-insight', {
            headers: { Authorization: `Bearer ${token}` },
        });

        if (!response.ok) {
            const err = await response.json();
            content.textContent = err.fallback || 'Failed to generate insight. Is the Ollama service running?';
            status.textContent = 'Model: TinyLlama | Status: Error';
            return;
        }

        const data = await response.json();
        delete content.dataset.chatMode;
        content.textContent = data.insight || data.fallback || 'No insight generated.';
        status.textContent = `Model: ${data.model || 'TinyLlama'} | Generated: ${new Date().toLocaleString()}`;
    } catch (error) {
        content.textContent = `Error: ${error.message}. Make sure Ollama container is running and TinyLlama model is pulled.`;
        status.textContent = 'Model: TinyLlama | Status: Connection Failed';
    } finally {
        btn.disabled = false;
        btn.textContent = 'Generate Insight';
    }
}

async function askLLMInsight() {
    const btn = document.getElementById('btn-ask-llm');
    const input = document.getElementById('llm-chat-input');
    const status = document.getElementById('llm-status');
    const question = input?.value.trim();

    if (!question) {
        input?.focus();
        return;
    }

    btn.disabled = true;
    btn.textContent = 'Asking...';
    status.textContent = 'Model: TinyLlama (1.1B) | Status: Processing custom insight...';

    try {
        const data = await api.askInsight(question);
        renderChatInsight(question, data.insight || data.fallback || 'No insight generated.');
        status.textContent = `Model: ${data.model || 'TinyLlama'} | Generated: ${new Date().toLocaleString()}`;
        input.value = '';
    } catch (error) {
        renderChatInsight(question, `Error: ${error.message}`);
        status.textContent = 'Model: TinyLlama | Status: Error';
    } finally {
        btn.disabled = false;
        btn.textContent = 'Ask AI';
    }
}

async function generateSalesAnalysis() {
    const btn = document.getElementById('btn-sales-analysis');
    const content = document.getElementById('llm-sales-content');

    btn.disabled = true;
    btn.textContent = 'Analyzing...';
    content.textContent = 'Generating detailed sales analysis using TinyLlama...';

    try {
        const token = localStorage.getItem('dashboard_token');
        const response = await fetch('/api/insights/llm/sales-analysis', {
            headers: { Authorization: `Bearer ${token}` },
        });

        if (!response.ok) {
            const err = await response.json();
            content.textContent = err.fallback || 'Failed to generate sales analysis.';
            return;
        }

        const data = await response.json();
        content.textContent = data.analysis || data.fallback || 'No analysis generated.';
    } catch (error) {
        content.textContent = `Error: ${error.message}`;
    } finally {
        btn.disabled = false;
        btn.textContent = 'Analyze Sales';
    }
}

async function generateForecastNarrative() {
    const btn = document.getElementById('btn-forecast-narrative');
    const content = document.getElementById('llm-forecast-content');

    btn.disabled = true;
    btn.textContent = 'Generating...';
    content.textContent = 'Creating forecast narrative using TinyLlama...';

    try {
        const token = localStorage.getItem('dashboard_token');
        const response = await fetch('/api/insights/llm/forecast-narrative', {
            headers: { Authorization: `Bearer ${token}` },
        });

        if (!response.ok) {
            const err = await response.json();
            content.textContent = err.fallback || 'Failed to generate forecast narrative.';
            return;
        }

        const data = await response.json();
        content.textContent = data.narrative || data.fallback || 'No narrative generated.';
    } catch (error) {
        content.textContent = `Error: ${error.message}`;
    } finally {
        btn.disabled = false;
        btn.textContent = 'Explain Forecast';
    }
}

async function checkLLMHealth() {
    try {
        const token = localStorage.getItem('dashboard_token');
        if (!token) return;

        const response = await fetch('/api/insights/llm/health', {
            headers: { Authorization: `Bearer ${token}` },
        });

        if (!response.ok) {
            throw new Error('Health check failed');
        }

        const data = await response.json();
        const status = document.getElementById('llm-status');
        if (!status) return;

        if (data.ready) {
            status.textContent = `Model: TinyLlama (1.1B) | Status: Ready | Ollama: ${data.status}`;
        } else {
            status.innerHTML = 'Model: TinyLlama | Status: Model not loaded. <button onclick="pullModel()" class="btn-sm">Pull Model</button>';
        }
    } catch (error) {
        const status = document.getElementById('llm-status');
        if (status) {
            status.textContent = 'Model: TinyLlama | Status: Connection Failed';
        }
    }
}

async function pullModel() {
    const status = document.getElementById('llm-status');
    if (status) {
        status.textContent = 'Model: TinyLlama | Status: Pulling model...';
    }

    try {
        const token = localStorage.getItem('dashboard_token');
        const response = await fetch('/api/insights/llm/pull-model', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
        });

        if (!response.ok) {
            throw new Error('Failed to pull TinyLlama model');
        }

        if (status) {
            status.textContent = 'Model: TinyLlama | Status: Model pulled successfully';
        }

        setTimeout(checkLLMHealth, 2000);
    } catch (error) {
        if (status) {
            status.textContent = `Model: TinyLlama | Status: ${error.message}`;
        }
    }
}

setTimeout(checkLLMHealth, 3000);

document.getElementById('llm-chat-input')?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        askLLMInsight();
    }
});
