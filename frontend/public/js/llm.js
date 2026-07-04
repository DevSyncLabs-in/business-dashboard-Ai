// LLM Insights Module - TinyLlama via Ollama
// Handles LLM-powered insight generation buttons

async function generateLLMInsight() {
    const btn = document.getElementById('btn-generate-llm');
    const content = document.getElementById('llm-insight-content');
    const status = document.getElementById('llm-status');

    btn.disabled = true;
    btn.textContent = '⏳ Generating...';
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

async function generateSalesAnalysis() {
    const btn = document.getElementById('btn-sales-analysis');
    const content = document.getElementById('llm-sales-content');

    btn.disabled = true;
    btn.textContent = '⏳ Analyzing...';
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
    btn.textContent = '⏳ Generating...';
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

// Check LLM health on load
async function checkLLMHealth() {
    try {
        const token = localStorage.getItem('dashboard_token');
        if (!token) return;

        const response = await fetch('/api/insights/llm/health', {
            headers: { Authorization: `Bearer ${token}` },
        });

        if (response.ok) {
            const data = await response.json();
            const status = document.getElementById('llm-status');
            if (status) {
                if (data.ready) {
                    status.textContent = `Model: TinyLlama (1.1B) | Status: ✅ Ready | Ollama: ${data.status}`;
                } else {
                    status.innerHTML = `Model: TinyLlama | Status: ⚠️ Model not loaded. 
                        <button onclick="pullModel()" class="btn-sm">Pull Model</button>`;
                }
            }
        }
    } catch (e) {
        const status = document.getElementById('llm-status');
        if (status) {
            status.textContent = 'Model: TinyLlama | Status: ❌ Ollama service unreachable';
        }
    }
}

async function pullModel() {
    const status = document.getElementById('llm-status');
    status.textContent = 'Pulling TinyLlama model... This may take several minutes on first run.';

    try {
        const token = localStorage.getItem('dashboard_token');
        const response = await fetch('/api/insights/llm/pull-model', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
        });

        if (response.ok) {
            status.textContent = 'Model: TinyLlama (1.1B) | Status: ✅ Ready';
        } else {
            status.textContent = 'Failed to pull model. Check Ollama logs.';
        }
    } catch (error) {
        status.textContent = `Pull failed: ${error.message}`;
    }
}

// Auto-check health after page loads
setTimeout(checkLLMHealth, 3000);
