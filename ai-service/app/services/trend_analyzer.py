import os
import numpy as np
import pandas as pd
from datetime import datetime, timedelta
from pymongo import MongoClient


MONGODB_URI = os.getenv(
    "MONGODB_URI",
    "mongodb://admin:securepass123@mongodb:27017/business_analytics?authSource=admin",
)


class TrendAnalyzer:
    def __init__(self):
        self.client = None

    def _get_db(self):
        if not self.client:
            self.client = MongoClient(MONGODB_URI)
        return self.client["business_analytics"]

    def analyze(self):
        """Analyze business trends from historical data."""
        try:
            db = self._get_db()
            collection = db["salesdatas"]
            ninety_days_ago = datetime.now() - timedelta(days=90)

            # Monthly trend
            monthly_pipeline = [
                {"$match": {"date": {"$gte": ninety_days_ago}}},
                {
                    "$group": {
                        "_id": {
                            "month": {"$month": "$date"},
                            "year": {"$year": "$date"},
                        },
                        "revenue": {"$sum": "$revenue"},
                        "profit": {"$sum": "$profit"},
                        "orders": {"$sum": 1},
                        "avgOrderValue": {"$avg": "$revenue"},
                    }
                },
                {"$sort": {"_id.year": 1, "_id.month": 1}},
            ]

            # Category performance
            category_pipeline = [
                {"$match": {"date": {"$gte": ninety_days_ago}}},
                {
                    "$group": {
                        "_id": "$category",
                        "totalRevenue": {"$sum": "$revenue"},
                        "totalProfit": {"$sum": "$profit"},
                        "orderCount": {"$sum": 1},
                        "avgOrderValue": {"$avg": "$revenue"},
                    }
                },
                {"$sort": {"totalRevenue": -1}},
            ]

            # Region performance
            region_pipeline = [
                {"$match": {"date": {"$gte": ninety_days_ago}}},
                {
                    "$group": {
                        "_id": "$region",
                        "totalRevenue": {"$sum": "$revenue"},
                        "orderCount": {"$sum": 1},
                    }
                },
                {"$sort": {"totalRevenue": -1}},
            ]

            # Channel performance
            channel_pipeline = [
                {"$match": {"date": {"$gte": ninety_days_ago}}},
                {
                    "$group": {
                        "_id": "$channel",
                        "totalRevenue": {"$sum": "$revenue"},
                        "orderCount": {"$sum": 1},
                    }
                },
                {"$sort": {"totalRevenue": -1}},
            ]

            monthly = list(collection.aggregate(monthly_pipeline))
            categories = list(collection.aggregate(category_pipeline))
            regions = list(collection.aggregate(region_pipeline))
            channels = list(collection.aggregate(channel_pipeline))

            # Generate insights
            insights = self._generate_insights(monthly, categories, regions, channels)

            return {
                "monthlyTrends": monthly,
                "categoryPerformance": categories,
                "regionPerformance": regions,
                "channelPerformance": channels,
                "insights": insights,
                "source": "ai-service",
            }

        except Exception as e:
            return {"error": str(e), "source": "ai-service"}

    def _generate_insights(self, monthly, categories, regions, channels):
        """Generate actionable insights from trend data."""
        insights = []

        # Revenue trend
        if len(monthly) >= 2:
            latest = monthly[-1]["revenue"]
            previous = monthly[-2]["revenue"]
            change = ((latest - previous) / previous * 100) if previous else 0
            direction = "increased" if change > 0 else "decreased"
            insights.append(
                f"Monthly revenue has {direction} by {abs(round(change, 1))}% compared to the previous month."
            )

        # Top category
        if categories:
            top = categories[0]
            insights.append(
                f"'{top['_id']}' is the top-performing category with ₹{round(top['totalRevenue']):,} in revenue."
            )

        # Top region
        if regions:
            top_region = regions[0]
            insights.append(
                f"'{top_region['_id']}' leads regional sales with {top_region['orderCount']} orders."
            )

        # Channel insight
        if channels:
            top_channel = channels[0]
            insights.append(
                f"'{top_channel['_id']}' channel contributes the highest revenue at ₹{round(top_channel['totalRevenue']):,}."
            )

        # Growth recommendation
        if len(monthly) >= 2:
            growth_rate = (
                (monthly[-1]["revenue"] - monthly[0]["revenue"])
                / monthly[0]["revenue"]
                * 100
            ) if monthly[0]["revenue"] else 0
            if growth_rate > 10:
                insights.append(
                    "Strong growth trajectory detected. Consider scaling infrastructure to meet increasing demand."
                )
            elif growth_rate < -5:
                insights.append(
                    "Revenue decline detected. Review pricing strategy and customer acquisition efforts."
                )

        return insights

    def generate_summary(self):
        """Generate a natural language business summary."""
        try:
            db = self._get_db()
            collection = db["salesdatas"]
            thirty_days_ago = datetime.now() - timedelta(days=30)

            stats = list(
                collection.aggregate(
                    [
                        {"$match": {"date": {"$gte": thirty_days_ago}}},
                        {
                            "$group": {
                                "_id": None,
                                "totalRevenue": {"$sum": "$revenue"},
                                "totalProfit": {"$sum": "$profit"},
                                "totalOrders": {"$sum": 1},
                                "avgOrderValue": {"$avg": "$revenue"},
                                "categories": {"$addToSet": "$category"},
                                "regions": {"$addToSet": "$region"},
                            }
                        },
                    ]
                )
            )

            if not stats:
                return {
                    "summary": "Insufficient data to generate summary.",
                    "generatedAt": datetime.now().isoformat(),
                }

            s = stats[0]
            profit_margin = (
                round(s["totalProfit"] / s["totalRevenue"] * 100, 1)
                if s["totalRevenue"]
                else 0
            )

            summary = (
                f"Over the past 30 days, the business generated ₹{round(s['totalRevenue']):,} in total revenue "
                f"across {s['totalOrders']} orders, achieving a profit margin of {profit_margin}%. "
                f"The average order value stands at ₹{round(s['avgOrderValue']):,}. "
                f"Operations span {len(s['regions'])} regions with {len(s['categories'])} active product categories. "
            )

            if profit_margin > 40:
                summary += "The healthy profit margin indicates strong pricing strategy and operational efficiency. "
            elif profit_margin < 20:
                summary += "The profit margin suggests room for cost optimization or pricing adjustments. "

            summary += "AI models continue to monitor patterns and will alert on significant deviations."

            return {
                "summary": summary,
                "generatedAt": datetime.now().isoformat(),
                "metrics": {
                    "revenue": round(s["totalRevenue"]),
                    "profit": round(s["totalProfit"]),
                    "orders": s["totalOrders"],
                    "profitMargin": profit_margin,
                    "avgOrderValue": round(s["avgOrderValue"]),
                },
                "source": "ai-service",
            }

        except Exception as e:
            return {
                "summary": f"Error generating summary: {str(e)}",
                "generatedAt": datetime.now().isoformat(),
                "source": "ai-service",
            }
