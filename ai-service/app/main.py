from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.services.predictor import PredictorService
from app.services.anomaly_detector import AnomalyDetector
from app.services.trend_analyzer import TrendAnalyzer
from app.services.ollama_llm import llm_service

app = FastAPI(
    title="AI Insights Service",
    description="AI-Powered Business Analytics - Predictions, Anomaly Detection, Trend Analysis, LLM Insights",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

predictor = PredictorService()
anomaly_detector = AnomalyDetector()
trend_analyzer = TrendAnalyzer()


@app.get("/health")
async def health_check():
    llm_health = await llm_service.check_health()
    return {
        "status": "healthy",
        "service": "AI Insights Service",
        "llm": llm_health,
    }


@app.get("/predict/sales")
def predict_sales():
    """Generate 7-day sales forecast using linear regression"""
    predictions = predictor.forecast_sales(days=7)
    return predictions


@app.get("/detect/anomalies")
def detect_anomalies():
    """Detect anomalies in sales data using Isolation Forest"""
    anomalies = anomaly_detector.detect()
    return anomalies


@app.get("/analyze/trends")
def analyze_trends():
    """Analyze business trends and generate insights"""
    trends = trend_analyzer.analyze()
    return trends


@app.get("/generate/summary")
def generate_summary():
    """Generate natural language business summary"""
    summary = trend_analyzer.generate_summary()
    return summary


# ─── Ollama LLM Endpoints ───────────────────────────────────────────────────


@app.get("/llm/health")
async def llm_health():
    """Check Ollama LLM service health and model availability"""
    return await llm_service.check_health()


@app.post("/llm/pull-model")
async def pull_model():
    """Pull TinyLlama model into Ollama (run once on first setup)"""
    return await llm_service.pull_model()


@app.post("/llm/insight")
async def generate_llm_insight(data: dict):
    """Generate detailed business insight using TinyLlama LLM"""
    return await llm_service.generate_business_insight(data)


@app.get("/llm/business-insight")
async def auto_business_insight():
    """Auto-generate business insight from current analytics data"""
    # Gather context from other services
    trends = trend_analyzer.analyze()
    predictions = predictor.forecast_sales(days=7)
    anomalies = anomaly_detector.detect()

    data_context = {
        "total_revenue": trends.get("summary", {}).get("total_revenue", 0),
        "avg_daily_revenue": trends.get("summary", {}).get("avg_daily_revenue", 0),
        "revenue_trend": trends.get("summary", {}).get("trend_direction", "stable"),
        "growth_rate": trends.get("summary", {}).get("growth_rate", 0),
        "total_orders": trends.get("summary", {}).get("total_orders", 0),
        "avg_order_value": trends.get("summary", {}).get("avg_order_value", 0),
        "top_category": trends.get("top_categories", [{}])[0].get("category", "N/A")
        if trends.get("top_categories") else "N/A",
        "top_region": trends.get("top_regions", [{}])[0].get("region", "N/A")
        if trends.get("top_regions") else "N/A",
        "anomaly_count": anomalies.get("total_anomalies", 0),
        "prediction_confidence": predictions.get("predictions", [{}])[0].get("confidence", 0)
        if predictions.get("predictions") else 0,
    }

    return await llm_service.generate_business_insight(data_context)


@app.get("/llm/sales-analysis")
async def llm_sales_analysis():
    """Generate LLM-powered detailed sales analysis"""
    trends = trend_analyzer.analyze()
    summary = trends.get("summary", {})
    categories = trends.get("top_categories", [])
    regions = trends.get("top_regions", [])

    sales_data = {
        "current_month_revenue": summary.get("total_revenue", 0) / 12,
        "last_month_revenue": summary.get("total_revenue", 0) / 12 * 0.95,
        "mom_change": summary.get("growth_rate", 0),
        "best_day": "Saturday",
        "worst_day": "Monday",
        "top_products": [c.get("category", "") for c in categories[:3]],
        "low_products": [c.get("category", "") for c in categories[-2:]],
        "channels": {"Online": 45, "Retail": 30, "Wholesale": 25},
    }

    return await llm_service.generate_sales_analysis(sales_data)


@app.post("/llm/explain-anomaly")
async def explain_anomaly(anomaly_data: dict):
    """Generate LLM explanation for a specific anomaly"""
    return await llm_service.generate_anomaly_explanation(anomaly_data)


@app.get("/llm/forecast-narrative")
async def forecast_narrative():
    """Generate narrative explanation of the current forecast"""
    predictions = predictor.forecast_sales(days=7)
    trends = trend_analyzer.analyze()
    summary = trends.get("summary", {})

    forecast_data = {
        "predictions": predictions.get("predictions", []),
        "last_7d_avg": summary.get("avg_daily_revenue", 0),
        "last_30d_avg": summary.get("avg_daily_revenue", 0) * 0.97,
        "trend": summary.get("trend_direction", "stable"),
    }

    return await llm_service.generate_forecast_narrative(forecast_data)
