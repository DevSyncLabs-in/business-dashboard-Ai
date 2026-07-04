"""
Ollama LLM Service - Integrates TinyLlama model for generating
AI-powered natural language business insights and detailed analysis.
"""
import json
import os
from statistics import mean, pstdev
from typing import Any, Optional

import httpx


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

    async def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        max_tokens: int = 512,
        json_mode: bool = False,
        json_schema: Optional[dict] = None,
    ) -> str:
        """Generate text completion using the Ollama model."""
        try:
            payload = {
                "model": self.model,
                "prompt": prompt,
                "stream": False,
                "options": {
                    "temperature": 0.7,
                    "top_p": 0.9,
                    "num_predict": max_tokens,
                },
            }
            if system_prompt:
                payload["system"] = system_prompt
            if json_schema:
                payload["format"] = json_schema
            elif json_mode:
                payload["format"] = "json"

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

    def _safe_float(self, value: Any, default: float = 0.0) -> float:
        try:
            if value is None:
                return default
            if isinstance(value, str):
                cleaned = (
                    value.replace(",", "")
                    .replace("%", "")
                    .replace("$", "")
                    .strip()
                )
                if not cleaned:
                    return default
                value = cleaned
            return float(value)
        except (TypeError, ValueError):
            return default

    def _safe_int(self, value: Any, default: int = 0) -> int:
        return int(round(self._safe_float(value, default)))

    def _clean_records(self, records, identity_fields, normalizer):
        cleaned = []
        seen = set()
        removed_null = 0
        removed_duplicates = 0

        for record in records or []:
            if not isinstance(record, dict):
                removed_null += 1
                continue

            normalized = normalizer(record)
            if not normalized:
                removed_null += 1
                continue

            identity = tuple(normalized.get(field) for field in identity_fields)
            if any(value in (None, "", "N/A") for value in identity):
                removed_null += 1
                continue

            if identity in seen:
                removed_duplicates += 1
                continue

            seen.add(identity)
            cleaned.append(normalized)

        return cleaned, removed_null, removed_duplicates

    def _normalize_monthly_record(self, record: dict) -> Optional[dict]:
        period = record.get("_id", {})
        month = self._safe_int(period.get("month"))
        year = self._safe_int(period.get("year"))
        revenue = self._safe_float(record.get("revenue"))
        if not month or not year or revenue <= 0:
            return None

        return {
            "period": f"{year:04d}-{month:02d}",
            "revenue": revenue,
            "profit": self._safe_float(record.get("profit")),
            "orders": self._safe_int(record.get("orders")),
            "avgOrderValue": self._safe_float(record.get("avgOrderValue")),
        }

    def _normalize_dimension_record(self, record: dict) -> Optional[dict]:
        name = record.get("_id")
        if name in (None, ""):
            return None

        return {
            "name": str(name),
            "totalRevenue": self._safe_float(record.get("totalRevenue")),
            "totalProfit": self._safe_float(record.get("totalProfit")),
            "orderCount": self._safe_int(record.get("orderCount")),
            "avgOrderValue": self._safe_float(record.get("avgOrderValue")),
        }

    def _normalize_prediction_record(self, record: dict) -> Optional[dict]:
        date = record.get("date")
        predicted_revenue = self._safe_float(
            record.get("predictedRevenue", record.get("revenue"))
        )
        if not date or predicted_revenue <= 0:
            return None

        confidence = self._safe_float(record.get("confidence"), 0.6)
        if confidence > 1:
            confidence /= 100

        return {
            "date": str(date),
            "predictedRevenue": predicted_revenue,
            "confidence": max(0.0, min(0.99, confidence)),
            "lowerBound": self._safe_float(record.get("lowerBound"), predicted_revenue),
            "upperBound": self._safe_float(record.get("upperBound"), predicted_revenue),
        }

    def _normalize_anomaly_record(self, record: dict) -> Optional[dict]:
        date = record.get("date")
        revenue = self._safe_float(record.get("revenue", record.get("actual")))
        if not date or revenue <= 0:
            return None

        return {
            "date": str(date),
            "revenue": revenue,
            "expectedRevenue": self._safe_float(
                record.get("expectedRevenue", record.get("expected"))
            ),
            "deviation": self._safe_float(record.get("deviation")),
            "type": str(record.get("type", "inconsistency")),
            "severity": str(record.get("severity", "medium")),
            "description": str(record.get("description", "")).strip(),
        }

    def _detect_spikes(self, records, value_field: str, label_field: str):
        if len(records) < 3:
            return []

        values = [self._safe_float(record.get(value_field)) for record in records]
        avg_value = mean(values)
        std_dev = pstdev(values) if len(values) > 1 else 0
        spikes = []

        for index, value in enumerate(values):
            previous = values[index - 1] if index > 0 else 0
            pct_change = ((value - previous) / previous * 100) if previous else 0
            z_score = ((value - avg_value) / std_dev) if std_dev else 0
            if abs(z_score) >= 1.75 or abs(pct_change) >= 30:
                spikes.append(
                    {
                        "label": records[index].get(label_field),
                        "value": round(value),
                        "zScore": round(z_score, 2),
                        "pctChange": round(pct_change, 1),
                        "direction": "up" if value >= avg_value else "down",
                    }
                )

        return spikes[:5]

    def _format_pct(self, value: float) -> str:
        return f"{value:+.1f}%"

    def _format_currency(self, value: float) -> str:
        return f"₹{value:,.0f}"

    def _prepare_business_context(self, data_context: dict) -> dict:
        monthly_raw = data_context.get("monthly_trends", [])
        categories_raw = data_context.get("category_performance", [])
        regions_raw = data_context.get("region_performance", [])
        channels_raw = data_context.get("channel_performance", [])
        predictions_raw = data_context.get("predictions", [])
        anomalies_raw = data_context.get("anomalies", [])

        monthly, monthly_nulls, monthly_dupes = self._clean_records(
            monthly_raw, ["period"], self._normalize_monthly_record
        )
        categories, category_nulls, category_dupes = self._clean_records(
            categories_raw, ["name"], self._normalize_dimension_record
        )
        regions, region_nulls, region_dupes = self._clean_records(
            regions_raw, ["name"], self._normalize_dimension_record
        )
        channels, channel_nulls, channel_dupes = self._clean_records(
            channels_raw, ["name"], self._normalize_dimension_record
        )
        predictions, prediction_nulls, prediction_dupes = self._clean_records(
            predictions_raw, ["date"], self._normalize_prediction_record
        )
        anomalies, anomaly_nulls, anomaly_dupes = self._clean_records(
            anomalies_raw, ["date", "type"], self._normalize_anomaly_record
        )

        summary_metrics = data_context.get("summary") or data_context.get("metrics") or {}
        total_revenue = self._safe_float(
            summary_metrics.get("revenue", data_context.get("total_revenue"))
        )
        total_orders = self._safe_int(
            summary_metrics.get("orders", data_context.get("total_orders"))
        )
        avg_order_value = self._safe_float(
            summary_metrics.get("avgOrderValue", data_context.get("avg_order_value"))
        )
        profit_margin = self._safe_float(
            summary_metrics.get("profitMargin", data_context.get("profit_margin"))
        )
        avg_daily_revenue = self._safe_float(
            data_context.get("avg_daily_revenue", total_revenue / 30 if total_revenue else 0)
        )

        current_period = monthly[-1] if monthly else {}
        historical_revenues = [record["revenue"] for record in monthly[:-1]]
        baseline_revenue = (
            mean(historical_revenues)
            if historical_revenues
            else mean([record["revenue"] for record in monthly]) if monthly else total_revenue
        )
        current_revenue = self._safe_float(current_period.get("revenue"), total_revenue)
        revenue_change_pct = (
            ((current_revenue - baseline_revenue) / baseline_revenue) * 100
            if baseline_revenue
            else 0.0
        )

        if avg_order_value <= 0 and total_orders > 0 and total_revenue > 0:
            avg_order_value = total_revenue / total_orders

        growth_rate = self._safe_float(data_context.get("growth_rate"), revenue_change_pct)
        trend_direction = data_context.get("revenue_trend") or (
            "upward" if growth_rate > 2 else "downward" if growth_rate < -2 else "stable"
        )

        prediction_confidences = [record["confidence"] for record in predictions]
        prediction_confidence = (
            mean(prediction_confidences)
            if prediction_confidences
            else self._safe_float(data_context.get("prediction_confidence"), 0.6)
        )
        forecast_average = (
            mean([record["predictedRevenue"] for record in predictions]) if predictions else 0.0
        )
        forecast_change_pct = (
            ((forecast_average - avg_daily_revenue) / avg_daily_revenue) * 100
            if avg_daily_revenue and forecast_average
            else 0.0
        )

        anomaly_count = self._safe_int(
            data_context.get("anomaly_count", data_context.get("anomalyCount", len(anomalies)))
        )
        if not anomaly_count:
            anomaly_count = len(anomalies)

        null_removed = (
            monthly_nulls
            + category_nulls
            + region_nulls
            + channel_nulls
            + prediction_nulls
            + anomaly_nulls
        )
        duplicate_removed = (
            monthly_dupes
            + category_dupes
            + region_dupes
            + channel_dupes
            + prediction_dupes
            + anomaly_dupes
        )

        total_raw_records = sum(
            len(records)
            for records in [
                monthly_raw,
                categories_raw,
                regions_raw,
                channels_raw,
                predictions_raw,
                anomalies_raw,
            ]
        )
        total_clean_records = sum(
            len(records)
            for records in [monthly, categories, regions, channels, predictions, anomalies]
        )
        completeness = (
            total_clean_records / total_raw_records if total_raw_records else 1.0
        )
        history_score = min(1.0, len(monthly) / 6) if monthly else 0.4
        data_quality_score = max(
            0.45,
            min(0.98, 0.55 * completeness + 0.30 * history_score + 0.15 * prediction_confidence),
        )

        revenue_spikes = self._detect_spikes(monthly, "revenue", "period")
        forecast_spikes = self._detect_spikes(predictions, "predictedRevenue", "date")
        inconsistencies = []
        if null_removed:
            inconsistencies.append(f"Removed {null_removed} null or malformed records before analysis.")
        if duplicate_removed:
            inconsistencies.append(f"Removed {duplicate_removed} duplicate records before analysis.")
        if revenue_spikes:
            inconsistencies.append(
                f"Detected {len(revenue_spikes)} abnormal historical spikes or drops against the monthly baseline."
            )
        if prediction_confidence < 0.65:
            inconsistencies.append(
                "Forecast confidence is below the preferred threshold, so predictive statements carry higher uncertainty."
            )

        top_category = categories[0]["name"] if categories else data_context.get("top_category", "N/A")
        top_region = regions[0]["name"] if regions else data_context.get("top_region", "N/A")
        top_channel = channels[0]["name"] if channels else "N/A"

        return {
            "summaryText": data_context.get("summary_text", ""),
            "trendInsights": data_context.get("trend_insights", []),
            "monthly": monthly,
            "categories": categories,
            "regions": regions,
            "channels": channels,
            "predictions": predictions,
            "anomalies": anomalies,
            "topCategory": top_category,
            "topRegion": top_region,
            "topChannel": top_channel,
            "totalRevenue": total_revenue,
            "totalOrders": total_orders,
            "avgOrderValue": avg_order_value,
            "avgDailyRevenue": avg_daily_revenue,
            "profitMargin": profit_margin,
            "currentRevenue": current_revenue,
            "baselineRevenue": baseline_revenue,
            "revenueChangePct": revenue_change_pct,
            "growthRate": growth_rate,
            "trendDirection": trend_direction,
            "forecastAverage": forecast_average,
            "forecastChangePct": forecast_change_pct,
            "predictionConfidence": prediction_confidence,
            "anomalyCount": anomaly_count,
            "revenueSpikes": revenue_spikes,
            "forecastSpikes": forecast_spikes,
            "dataQualityScore": data_quality_score,
            "preprocessing": {
                "nullRecordsRemoved": null_removed,
                "duplicateRecordsRemoved": duplicate_removed,
                "abnormalSpikesDetected": len(revenue_spikes) + len(forecast_spikes),
                "inconsistencies": inconsistencies,
                "recordsRetained": total_clean_records,
                "recordsReceived": total_raw_records,
            },
        }

    def _build_prompt_context(self, context: dict) -> dict:
        return {
            "summary": {
                "text": context["summaryText"],
                "totalRevenue": round(context["totalRevenue"], 2),
                "totalOrders": context["totalOrders"],
                "avgOrderValue": round(context["avgOrderValue"], 2),
                "avgDailyRevenue": round(context["avgDailyRevenue"], 2),
                "profitMargin": round(context["profitMargin"], 2),
            },
            "historicalBaseline": {
                "currentRevenue": round(context["currentRevenue"], 2),
                "baselineRevenue": round(context["baselineRevenue"], 2),
                "revenueChangePct": round(context["revenueChangePct"], 2),
                "growthRate": round(context["growthRate"], 2),
                "trendDirection": context["trendDirection"],
            },
            "commercialDrivers": {
                "topCategory": context["topCategory"],
                "topRegion": context["topRegion"],
                "topChannel": context["topChannel"],
            },
            "forecast": {
                "predictionConfidence": round(context["predictionConfidence"] * 100, 1),
                "forecastAverage": round(context["forecastAverage"], 2),
                "forecastChangePct": round(context["forecastChangePct"], 2),
                "sample": context["predictions"][:5],
            },
            "anomalies": {
                "count": context["anomalyCount"],
                "items": context["anomalies"][:5],
                "historicalSpikes": context["revenueSpikes"][:5],
            },
            "dataQuality": {
                "score": round(context["dataQualityScore"] * 100, 1),
                **context["preprocessing"],
            },
            "trendInsights": context["trendInsights"][:5],
        }

    def _parse_llm_json(self, response: str) -> Optional[dict]:
        if not response or response.startswith("Error:"):
            return None

        sanitized = response.strip().replace("```json", "").replace("```", "")
        start = sanitized.find("{")
        end = sanitized.rfind("}")
        if start == -1 or end == -1 or end <= start:
            return None

        try:
            return json.loads(sanitized[start : end + 1])
        except json.JSONDecodeError:
            return None

    def _normalize_section_text(self, value: Any) -> str:
        if isinstance(value, list):
            return " ".join(str(item).strip() for item in value if str(item).strip())
        if isinstance(value, dict):
            return str(value.get("text", "")).strip()
        return str(value or "").strip()

    def _fallback_sections(self, context: dict) -> dict:
        exec_summary = (
            f"Revenue is {context['trendDirection']} with current performance at "
            f"{self._format_currency(context['currentRevenue'])}, which is {self._format_pct(context['revenueChangePct'])} "
            f"against the historical baseline of {self._format_currency(context['baselineRevenue'])}. "
            f"{context['topCategory']} leads category performance while {context['topRegion']} remains the strongest region."
        )

        key_observations = (
            f"Average daily revenue is {self._format_currency(context['avgDailyRevenue'])} across {context['totalOrders']} orders, "
            f"with an average order value of {self._format_currency(context['avgOrderValue'])}. "
            f"{context['topChannel']} is the leading channel, and {context['anomalyCount']} notable anomalies were detected in the observed period."
        )

        business_risks = (
            f"Historical volatility includes {len(context['revenueSpikes'])} abnormal spikes or drops, and forecast confidence is "
            f"{context['predictionConfidence'] * 100:.1f}%. "
            f"If the current trend weakens or anomaly frequency rises, revenue stability and planning accuracy will deteriorate."
        )

        cost_optimization = (
            f"Profit margin is {context['profitMargin']:.1f}%, which should be reviewed alongside channel mix and anomaly-driven waste. "
            f"Prioritize spend behind {context['topChannel']} and reduce leakage from low-signal records, duplicate entries, and avoidable operational variance."
        )

        performance_trends = (
            f"Current revenue is tracking {self._format_pct(context['growthRate'])} versus the historical baseline, with {context['topCategory']} and "
            f"{context['topRegion']} driving the strongest contribution. "
            f"Trend signals remain {context['trendDirection']}, supported by {len(context['monthly'])} cleaned historical periods."
        )

        forecast_analysis = (
            f"The next forecast window averages {self._format_currency(context['forecastAverage'])} per day, which is "
            f"{self._format_pct(context['forecastChangePct'])} versus the current daily baseline. "
            f"Prediction confidence is {context['predictionConfidence'] * 100:.1f}%, so the forecast should be used directionally rather than as a hard commitment."
        )

        recommended_actions = (
            f"Increase focus on {context['topCategory']} in {context['topRegion']}; investigate the highest-severity anomalies before the next planning cycle; "
            f"and align inventory or staffing to the {context['trendDirection']} demand pattern indicated by the forecast."
        )

        accuracy_improvements = (
            f"The pipeline removed {context['preprocessing']['nullRecordsRemoved']} null records and "
            f"{context['preprocessing']['duplicateRecordsRemoved']} duplicate records before prompting Ollama. "
            f"Accuracy will improve further with longer clean history, richer event annotations, and feedback on forecast misses."
        )

        return {
            "executive_summary": exec_summary,
            "key_observations": key_observations,
            "business_risks": business_risks,
            "cost_optimization_opportunities": cost_optimization,
            "performance_trends": performance_trends,
            "forecast_analysis": forecast_analysis,
            "recommended_actions": recommended_actions,
            "accuracy_improvements": accuracy_improvements,
        }

    def _section_confidences(self, context: dict) -> dict:
        data_quality = context["dataQualityScore"]
        history_score = min(1.0, len(context["monthly"]) / 6) if context["monthly"] else 0.45
        prediction_score = max(0.45, min(0.98, context["predictionConfidence"]))
        anomaly_support = 0.85 if context["anomalies"] or context["revenueSpikes"] else 0.65
        preprocessing_support = 0.90 if not context["preprocessing"]["inconsistencies"] else 0.72

        scores = {
            "executiveSummary": 0.45 * data_quality + 0.35 * history_score + 0.20 * anomaly_support,
            "keyObservations": 0.50 * data_quality + 0.30 * history_score + 0.20 * anomaly_support,
            "businessRisks": 0.35 * data_quality + 0.25 * history_score + 0.40 * anomaly_support,
            "costOptimizationOpportunities": 0.45 * data_quality + 0.20 * history_score + 0.35 * preprocessing_support,
            "performanceTrends": 0.40 * data_quality + 0.45 * history_score + 0.15 * anomaly_support,
            "forecastAnalysis": 0.30 * data_quality + 0.25 * history_score + 0.45 * prediction_score,
            "recommendedActions": 0.35 * data_quality + 0.30 * history_score + 0.20 * anomaly_support + 0.15 * prediction_score,
            "accuracyImprovements": 0.40 * data_quality + 0.20 * history_score + 0.40 * preprocessing_support,
        }

        return {
            name: round(max(0.55, min(0.98, value)), 3)
            for name, value in scores.items()
        }

    def _format_structured_insight(self, sections: dict, confidences: dict, overall_confidence: float) -> str:
        ordered_sections = [
            ("Executive Summary", "executiveSummary"),
            ("Key Observations", "keyObservations"),
            ("Business Risks", "businessRisks"),
            ("Cost Optimization Opportunities", "costOptimizationOpportunities"),
            ("Performance Trends", "performanceTrends"),
            ("Forecast Analysis", "forecastAnalysis"),
            ("Recommended Actions", "recommendedActions"),
            ("AI Confidence Score", "aiConfidenceScore"),
            ("Accuracy Improvements", "accuracyImprovements"),
        ]

        lines = []
        for title, key in ordered_sections:
            if key == "aiConfidenceScore":
                lines.append(title)
                lines.append(f"Overall confidence: {overall_confidence * 100:.1f}%")
                lines.append("")
                continue

            section = sections.get(key, {})
            lines.append(f"{title} (Confidence: {confidences.get(key, overall_confidence) * 100:.1f}%)")
            lines.append(section.get("text", ""))
            lines.append("")

        return "\n".join(lines).strip()

    async def generate_business_insight(self, data_context: dict) -> dict:
        """Generate detailed business insight from analytics data."""
        prepared_context = self._prepare_business_context(data_context)
        prompt_context = self._build_prompt_context(prepared_context)
        user_query = str(data_context.get("user_query", "")).strip()

        system_prompt = (
            "You are an expert business analyst AI assistant. "
            "Use the cleaned analytics context exactly as provided. "
            "Compare current metrics with historical baselines, call out abnormal spikes or inconsistencies, "
            "and keep reasoning grounded in the supplied numbers. "
            "Return only valid JSON with these exact keys: executive_summary, key_observations, "
            "business_risks, cost_optimization_opportunities, performance_trends, forecast_analysis, "
            "recommended_actions, accuracy_improvements. Do not wrap the JSON in markdown."
        )

        prompt = (
            "Analyze the cleaned business analytics context below. "
            "Each section should be 2-4 concise sentences with no placeholders. "
            "Use the preprocessing notes, anomaly results, forecast confidence, and historical baselines in your reasoning.\n\n"
            f"CLEANED_CONTEXT = {json.dumps(prompt_context, indent=2)}"
        )

        if user_query:
            prompt += (
                "\n\nUSER_FOCUS = "
                f"{user_query}\nRespond to this focus area directly while preserving the required section structure."
            )

        response = await self.generate(prompt, system_prompt)
        llm_sections = self._parse_llm_json(response) or self._fallback_sections(prepared_context)
        fallback_sections = self._fallback_sections(prepared_context)

        section_map = {
            "executiveSummary": self._normalize_section_text(
                llm_sections.get("executive_summary") or fallback_sections["executive_summary"]
            ),
            "keyObservations": self._normalize_section_text(
                llm_sections.get("key_observations") or fallback_sections["key_observations"]
            ),
            "businessRisks": self._normalize_section_text(
                llm_sections.get("business_risks") or fallback_sections["business_risks"]
            ),
            "costOptimizationOpportunities": self._normalize_section_text(
                llm_sections.get("cost_optimization_opportunities")
                or fallback_sections["cost_optimization_opportunities"]
            ),
            "performanceTrends": self._normalize_section_text(
                llm_sections.get("performance_trends") or fallback_sections["performance_trends"]
            ),
            "forecastAnalysis": self._normalize_section_text(
                llm_sections.get("forecast_analysis") or fallback_sections["forecast_analysis"]
            ),
            "recommendedActions": self._normalize_section_text(
                llm_sections.get("recommended_actions") or fallback_sections["recommended_actions"]
            ),
            "accuracyImprovements": self._normalize_section_text(
                llm_sections.get("accuracy_improvements") or fallback_sections["accuracy_improvements"]
            ),
        }

        confidences = self._section_confidences(prepared_context)
        overall_confidence = round(mean(confidences.values()), 3)
        confidence_label = (
            "high" if overall_confidence >= 0.8 else "moderate" if overall_confidence >= 0.65 else "low"
        )

        sections = {
            key: {"text": text, "confidence": confidences[key]}
            for key, text in section_map.items()
        }

        return {
            "insight": self._format_structured_insight(sections, confidences, overall_confidence),
            "sections": sections,
            "aiConfidenceScore": {
                "score": overall_confidence,
                "label": confidence_label,
            },
            "preprocessing": prepared_context["preprocessing"],
            "contextSummary": {
                "trendDirection": prepared_context["trendDirection"],
                "revenueChangePct": round(prepared_context["revenueChangePct"], 2),
                "forecastChangePct": round(prepared_context["forecastChangePct"], 2),
                "predictionConfidence": round(prepared_context["predictionConfidence"], 3),
                "anomalyCount": prepared_context["anomalyCount"],
                "topCategory": prepared_context["topCategory"],
                "topRegion": prepared_context["topRegion"],
                "topChannel": prepared_context["topChannel"],
            },
            "model": self.model,
            "source": "ai-service",
            "data_context": prompt_context,
            "rawResponse": response,
        }

    async def generate_sales_analysis(self, sales_data: dict) -> dict:
        """Generate detailed sales analysis narrative."""
        system_prompt = (
            "You are a sales analytics expert. Analyze sales data and provide "
            "clear insights about performance, patterns, and improvement areas."
        )

        prompt = f"""Analyze this sales performance data:

Monthly Sales Summary:
- This Month Revenue: ₹{sales_data.get('current_month_revenue', 0):,.2f}
- Last Month Revenue: ₹{sales_data.get('last_month_revenue', 0):,.2f}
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

    def _fallback_product_insights(self, context: dict) -> dict:
        products = context.get("products", [])
        active_products = [product for product in products if self._safe_int(product.get("orders")) > 0]
        total_revenue = self._safe_float(context.get("summary", {}).get("totalRevenue"))
        top_product = products[0] if products else {}

        portfolio_summary = (
            f"Product revenue for the selected period is {self._format_currency(total_revenue)} "
            f"across {len(active_products)} active products. "
            f"{top_product.get('product', 'The leading product')} is the current revenue anchor."
        )

        product_insights = []
        for product in products:
            revenue = self._safe_float(product.get("revenue"))
            orders = self._safe_int(product.get("orders"))
            growth = self._safe_float(product.get("growthPercent"))
            margin = self._safe_float(product.get("profitMargin"))
            share = self._safe_float(product.get("revenueShare"))

            if not orders:
                risk = "high"
                insight = "No sales activity was recorded in the selected period."
                recommendation = "Recheck positioning, campaign coverage, and whether this product should stay in active focus."
            elif growth >= 15 and margin >= 40:
                risk = "low"
                insight = "This product combines strong growth with a healthy margin."
                recommendation = "Prioritize demos, upsell motions, and partner campaigns around this product."
            elif growth < -15:
                risk = "high"
                insight = "Revenue is down sharply versus the previous comparable period."
                recommendation = "Review lost opportunities, discounting pressure, and product messaging immediately."
            elif margin < 25:
                risk = "medium"
                insight = "Revenue exists, but profitability is below a comfortable operating range."
                recommendation = "Audit delivery effort, support load, and minimum deal size before scaling sales."
            else:
                risk = "medium"
                insight = f"This product contributes {share:.1f}% of portfolio revenue with stable operating signals."
                recommendation = "Run focused outreach in the best-fit segment and monitor conversion in the next cycle."

            product_insights.append(
                {
                    "product": product.get("product", "Unknown Product"),
                    "risk": risk,
                    "insight": insight,
                    "recommendation": recommendation,
                    "confidence": 0.68 if revenue else 0.58,
                }
            )

        return {
            "portfolio_summary": portfolio_summary,
            "product_insights": product_insights,
        }

    def _normalize_product_insight_items(self, llm_result: dict, fallback_result: dict, products: list) -> list:
        canonical_names = {
            str(product.get("product", "")).strip().lower(): str(product.get("product", "")).strip()
            for product in products
            if product.get("product")
        }
        fallback_map = {
            item["product"]: item
            for item in fallback_result.get("product_insights", [])
        }
        accepted = {}

        for item in llm_result.get("product_insights", []):
            if not isinstance(item, dict):
                continue

            product_key = str(item.get("product", "")).strip().lower()
            canonical_name = canonical_names.get(product_key)
            if not canonical_name:
                continue

            fallback_item = fallback_map.get(canonical_name, {})
            risk = str(item.get("risk", fallback_item.get("risk", "medium"))).strip().lower()
            if risk not in {"low", "medium", "high"}:
                risk = fallback_item.get("risk", "medium")

            confidence = self._safe_float(item.get("confidence"), fallback_item.get("confidence", 0.6))
            if confidence > 1:
                confidence /= 100

            accepted[canonical_name] = {
                "product": canonical_name,
                "risk": risk,
                "insight": self._normalize_section_text(item.get("insight")) or fallback_item.get("insight", ""),
                "recommendation": (
                    self._normalize_section_text(item.get("recommendation"))
                    or fallback_item.get("recommendation", "")
                ),
                "confidence": max(0.0, min(0.99, confidence)),
            }

        return [
            accepted.get(product["product"], fallback_map.get(product["product"]))
            for product in products
            if product.get("product")
        ]

    async def generate_product_insights(self, data_context: dict) -> dict:
        """Generate product-wise insights and recommendations using Ollama."""
        products = data_context.get("products", [])
        compact_products = [
            {
                "product": str(product.get("product", "")),
                "category": str(product.get("category", "")),
                "revenue": round(self._safe_float(product.get("revenue")), 2),
                "profit": round(self._safe_float(product.get("profit")), 2),
                "orders": self._safe_int(product.get("orders")),
                "avgOrderValue": round(self._safe_float(product.get("avgOrderValue")), 2),
                "growthPercent": round(self._safe_float(product.get("growthPercent")), 1),
                "profitMargin": round(self._safe_float(product.get("profitMargin")), 1),
                "revenueShare": round(self._safe_float(product.get("revenueShare")), 1),
                "regions": product.get("regions", [])[:3],
                "channels": product.get("channels", [])[:3],
            }
            for product in products[:20]
            if product.get("product")
        ]

        prompt_context = {
            "periodDays": self._safe_int(data_context.get("periodDays"), 30),
            "summary": data_context.get("summary", {}),
            "products": compact_products,
        }

        system_prompt = (
            "You are a product portfolio analyst for a business analytics dashboard. "
            "Use only the supplied product metrics. Return only valid JSON with exactly these keys: "
            "portfolio_summary and product_insights. product_insights must be an array with one item for every product, "
            "using keys product, risk, insight, recommendation, confidence. Risk must be low, medium, or high."
        )
        product_insight_schema = {
            "type": "object",
            "properties": {
                "portfolio_summary": {"type": "string"},
                "product_insights": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "product": {"type": "string"},
                            "risk": {"type": "string", "enum": ["low", "medium", "high"]},
                            "insight": {"type": "string"},
                            "recommendation": {"type": "string"},
                            "confidence": {"type": "number"},
                        },
                        "required": ["product", "risk", "insight", "recommendation", "confidence"],
                    },
                },
            },
            "required": ["portfolio_summary", "product_insights"],
        }

        prompt = (
            "Create product-wise AI insights from this context. "
            "Keep each insight and recommendation under 24 words. "
            "Mention concrete business actions, not generic advice. "
            "Do not invent product names, forecasts, currency amounts, customers, or regions. "
            "Use only the products and metrics in PRODUCT_CONTEXT.\n\n"
            f"PRODUCT_CONTEXT = {json.dumps(prompt_context, indent=2)}"
        )

        response = await self.generate(
            prompt,
            system_prompt,
            max_tokens=1400,
            json_schema=product_insight_schema,
        )
        llm_result = self._parse_llm_json(response)
        fallback_result = self._fallback_product_insights(prompt_context)
        structured_from_ollama = (
            isinstance(llm_result, dict)
            and isinstance(llm_result.get("product_insights"), list)
        )

        if structured_from_ollama:
            product_insights = self._normalize_product_insight_items(
                llm_result,
                fallback_result,
                compact_products,
            )
        else:
            llm_result = fallback_result
            product_insights = fallback_result.get("product_insights", [])

        return {
            "portfolioSummary": fallback_result.get("portfolio_summary", ""),
            "productInsights": product_insights,
            "model": self.model,
            "source": "ollama" if structured_from_ollama else "ai-service-fallback",
            "usedOllama": bool(response and not response.startswith("Error:")),
            "structuredFromOllama": structured_from_ollama,
            "rawResponse": response,
        }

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
- Expected Value: ₹{anomaly_data.get('expected', 0):,.2f}
- Actual Value: ₹{anomaly_data.get('actual', 0):,.2f}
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
            [f"  - {p.get('date', '?')}: ₹{p.get('revenue', p.get('predictedRevenue', 0)):,.2f} "
             f"(confidence: {p.get('confidence', 0):.0f}%)"
             for p in predictions[:7]]
        )

        prompt = f"""Explain this 7-day sales forecast to a business manager:

Forecast Predictions:
{pred_text}

Historical Context:
- Last 7 Days Average: ₹{forecast_data.get('last_7d_avg', 0):,.2f}
- Last 30 Days Average: ₹{forecast_data.get('last_30d_avg', 0):,.2f}
- Overall Trend Direction: {forecast_data.get('trend', 'stable')}

Explain what these predictions mean for the business and any risks to consider."""

        response = await self.generate(prompt, system_prompt)
        return {"narrative": response, "model": self.model}


# Singleton instance
llm_service = OllamaLLMService()
