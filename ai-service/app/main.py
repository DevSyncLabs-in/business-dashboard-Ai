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


def build_business_insight_context(user_query: str = ""):
    """Build the shared data context used for automated and chat-based LLM insights."""
    trends = trend_analyzer.analyze()
    summary = trend_analyzer.generate_summary()
    predictions = predictor.forecast_sales(days=7)
    anomalies = anomaly_detector.detect()

    summary_metrics = summary.get("metrics", {})

    return {
        "summary_text": summary.get("summary", ""),
        "summary": summary_metrics,
        "total_revenue": summary_metrics.get("revenue", 0),
        "avg_daily_revenue": (summary_metrics.get("revenue", 0) / 30)
        if summary_metrics.get("revenue") else 0,
        "revenue_trend": predictions.get("trend", "stable"),
        "growth_rate": predictions.get("r2Score", 0) * 100
        if predictions.get("model") == "LinearRegression" else 0,
        "total_orders": summary_metrics.get("orders", 0),
        "avg_order_value": summary_metrics.get("avgOrderValue", 0),
        "top_category": trends.get("categoryPerformance", [{}])[0].get("_id", "N/A")
        if trends.get("categoryPerformance") else "N/A",
        "top_region": trends.get("regionPerformance", [{}])[0].get("_id", "N/A")
        if trends.get("regionPerformance") else "N/A",
        "monthly_trends": trends.get("monthlyTrends", []),
        "category_performance": trends.get("categoryPerformance", []),
        "region_performance": trends.get("regionPerformance", []),
        "channel_performance": trends.get("channelPerformance", []),
        "trend_insights": trends.get("insights", []),
        "anomaly_count": anomalies.get("anomalyCount", anomalies.get("total_anomalies", 0)),
        "anomalies": anomalies.get("anomalies", []),
        "predictions": predictions.get("predictions", []),
        "prediction_confidence": predictions.get("predictions", [{}])[0].get("confidence", 0)
        if predictions.get("predictions") else 0,
        "user_query": user_query.strip(),
    }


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
    query = str(data.get("question") or data.get("user_query") or "").strip()
    context = build_business_insight_context(query)

    if isinstance(data.get("context"), dict):
        context.update(data["context"])

    return await llm_service.generate_business_insight(context)


@app.get("/llm/business-insight")
async def auto_business_insight():
    """Auto-generate business insight from current analytics data"""
    return await llm_service.generate_business_insight(build_business_insight_context())


@app.get("/llm/sales-analysis")
async def llm_sales_analysis():
    """Generate LLM-powered detailed sales analysis"""
    trends = trend_analyzer.analyze()
    summary = trend_analyzer.generate_summary().get("metrics", {})
    categories = trends.get("categoryPerformance", [])

    sales_data = {
        "current_month_revenue": summary.get("revenue", 0) / 12,
        "last_month_revenue": summary.get("revenue", 0) / 12 * 0.95,
        "mom_change": 0,
        "best_day": "Saturday",
        "worst_day": "Monday",
        "top_products": [c.get("_id", "") for c in categories[:3]],
        "low_products": [c.get("_id", "") for c in categories[-2:]],
        "channels": {"Online": 45, "Retail": 30, "Wholesale": 25},
    }

    return await llm_service.generate_sales_analysis(sales_data)


@app.post("/llm/product-insights")
async def llm_product_insights(data: dict):
    """Generate product-wise AI insights from supplied product metrics."""
    return await llm_service.generate_product_insights(data)


@app.post("/llm/explain-anomaly")
async def explain_anomaly(anomaly_data: dict):
    """Generate LLM explanation for a specific anomaly"""
    return await llm_service.generate_anomaly_explanation(anomaly_data)


@app.get("/llm/forecast-narrative")
async def forecast_narrative():
    """Generate narrative explanation of the current forecast"""
    predictions = predictor.forecast_sales(days=7)
    trends = trend_analyzer.analyze()
    summary = trend_analyzer.generate_summary().get("metrics", {})

    forecast_data = {
        "predictions": predictions.get("predictions", []),
        "last_7d_avg": (summary.get("revenue", 0) / 30) if summary.get("revenue") else 0,
        "last_30d_avg": (summary.get("revenue", 0) / 30 * 0.97) if summary.get("revenue") else 0,
        "trend": predictions.get("trend", "stable"),
    }

    return await llm_service.generate_forecast_narrative(forecast_data)
