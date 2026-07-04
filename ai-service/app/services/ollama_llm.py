"""
Ollama LLM Service - Integrates TinyLlama model for generating
AI-powered natural language business insights and detailed analysis.
"""
import os
import httpx
import json
from typing import Optional


OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://ollama:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "tinyllama")
OLLAMA_TIMEOUT = 120.0


class OllamaLLMService:
    """Service for generating AI insights using Ollama TinyLlama model."""

    def __init__(self):
        self.base_url = OLLAMA_BASE_URL
        self.model = OLLAMA_MODEL
        self.is_ready = False

    async def check_health(self) -> dict:
        """Check if Ollama service is available and model is loaded."""
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(f"{self.base_url}/api/tags")
                if resp.status_code == 200:
                    models = resp.json().get("models", [])
                    model_names = [m.get("name", "") for m in models]
                    has_model = any(self.model in name for name in model_names)
                    self.is_ready = has_model
                    return {
                        "status": "healthy" if has_model else "model_not_loaded",
                        "ollama_url": self.base_url,
                        "model": self.model,
                        "available_models": model_names,
                        "ready": has_model,
                    }
            return {"status": "unhealthy", "ready": False}
        except Exception as e:
            return {"status": "unreachable", "error": str(e), "ready": False}

    async def pull_model(self) -> dict:
        """Pull the TinyLlama model into Ollama."""
        try:
            async with httpx.AsyncClient(timeout=600.0) as client:
                resp = await client.post(
                    f"{self.base_url}/api/pull",
                    json={"name": self.model},
                )
                if resp.status_code == 200:
                    self.is_ready = True
                    return {"status": "success", "model": self.model}
                return {"status": "failed", "code": resp.status_code}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    async def generate(self, prompt: str, system_prompt: Optional[str] = None) -> str:
        """Generate text completion using the Ollama model."""
        try:
            payload = {
                "model": self.model,
                "prompt": prompt,
                "stream": False,
                "options": {
                    "temperature": 0.7,
                    "top_p": 0.9,
                    "num_predict": 512,
                },
            }
            if system_prompt:
                payload["system"] = system_prompt

            async with httpx.AsyncClient(timeout=OLLAMA_TIMEOUT) as client:
                resp = await client.post(
                    f"{self.base_url}/api/generate",
                    json=payload,
                )
                if resp.status_code == 200:
                    return resp.json().get("response", "")
                return f"Error: Ollama returned status {resp.status_code}"
        except httpx.TimeoutException:
            return "Error: LLM request timed out. The model may still be loading."
        except Exception as e:
            return f"Error: {str(e)}"

    async def generate_business_insight(self, data_context: dict) -> dict:
        """Generate detailed business insight from analytics data."""
        system_prompt = (
            "You are an expert business analyst AI assistant. "
            "Analyze the provided business data and generate clear, actionable insights. "
            "Be concise, specific, and focus on key findings, trends, and recommendations. "
            "Format your response with sections: Summary, Key Findings, Trends, Recommendations."
        )

        prompt = f"""Analyze the following business analytics data and provide detailed insights:

Revenue Data:
- Total Revenue: ${data_context.get('total_revenue', 0):,.2f}
- Average Daily Revenue: ${data_context.get('avg_daily_revenue', 0):,.2f}
- Revenue Trend: {data_context.get('revenue_trend', 'stable')}
- Growth Rate: {data_context.get('growth_rate', 0):.1f}%

Sales Performance:
- Total Orders: {data_context.get('total_orders', 0)}
- Average Order Value: ${data_context.get('avg_order_value', 0):,.2f}
- Top Category: {data_context.get('top_category', 'N/A')}
- Top Region: {data_context.get('top_region', 'N/A')}

Anomalies Detected: {data_context.get('anomaly_count', 0)}
Prediction Confidence: {data_context.get('prediction_confidence', 0):.1f}%

Provide a detailed business analysis with actionable recommendations."""

        response = await self.generate(prompt, system_prompt)
        return {
            "insight": response,
            "model": self.model,
            "data_context": data_context,
        }

    async def generate_sales_analysis(self, sales_data: dict) -> dict:
        """Generate detailed sales analysis narrative."""
        system_prompt = (
            "You are a sales analytics expert. Analyze sales data and provide "
            "clear insights about performance, patterns, and improvement areas."
        )

        prompt = f"""Analyze this sales performance data:

Monthly Sales Summary:
- This Month Revenue: ${sales_data.get('current_month_revenue', 0):,.2f}
- Last Month Revenue: ${sales_data.get('last_month_revenue', 0):,.2f}
- Month-over-Month Change: {sales_data.get('mom_change', 0):.1f}%
- Best Performing Day: {sales_data.get('best_day', 'N/A')}
- Worst Performing Day: {sales_data.get('worst_day', 'N/A')}

Product Performance:
- Top Selling Products: {', '.join(sales_data.get('top_products', []))}
- Underperforming Products: {', '.join(sales_data.get('low_products', []))}

Channel Distribution:
{json.dumps(sales_data.get('channels', {}), indent=2)}

Provide specific recommendations to improve sales performance."""

        response = await self.generate(prompt, system_prompt)
        return {"analysis": response, "model": self.model}

    async def generate_anomaly_explanation(self, anomaly_data: dict) -> dict:
        """Generate natural language explanation for detected anomalies."""
        system_prompt = (
            "You are a data anomaly analyst. Explain detected anomalies in business data "
            "in simple terms. Suggest potential causes and recommended actions."
        )

        prompt = f"""Explain these detected anomalies in business data:

Anomaly Details:
- Date: {anomaly_data.get('date', 'N/A')}
- Metric: {anomaly_data.get('metric', 'revenue')}
- Expected Value: ${anomaly_data.get('expected', 0):,.2f}
- Actual Value: ${anomaly_data.get('actual', 0):,.2f}
- Deviation: {anomaly_data.get('deviation', 0):.1f}%
- Severity: {anomaly_data.get('severity', 'medium')}

Context:
- Day of Week: {anomaly_data.get('day_of_week', 'N/A')}
- Season: {anomaly_data.get('season', 'N/A')}
- Was there a holiday/event: {anomaly_data.get('event', 'Unknown')}

Explain what might have caused this anomaly and what action to take."""

        response = await self.generate(prompt, system_prompt)
        return {"explanation": response, "model": self.model}

    async def generate_forecast_narrative(self, forecast_data: dict) -> dict:
        """Generate narrative explanation of sales forecasts."""
        system_prompt = (
            "You are a business forecasting analyst. Explain forecast predictions "
            "in business-friendly language with confidence assessments and caveats."
        )

        predictions = forecast_data.get("predictions", [])
        pred_text = "\n".join(
            [f"  - {p.get('date', '?')}: ${p.get('revenue', 0):,.2f} "
             f"(confidence: {p.get('confidence', 0):.0f}%)"
             for p in predictions[:7]]
        )

        prompt = f"""Explain this 7-day sales forecast to a business manager:

Forecast Predictions:
{pred_text}

Historical Context:
- Last 7 Days Average: ${forecast_data.get('last_7d_avg', 0):,.2f}
- Last 30 Days Average: ${forecast_data.get('last_30d_avg', 0):,.2f}
- Overall Trend Direction: {forecast_data.get('trend', 'stable')}

Explain what these predictions mean for the business and any risks to consider."""

        response = await self.generate(prompt, system_prompt)
        return {"narrative": response, "model": self.model}


# Singleton instance
llm_service = OllamaLLMService()
