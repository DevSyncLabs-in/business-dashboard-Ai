import os
import numpy as np
import pandas as pd
from datetime import datetime, timedelta
from sklearn.ensemble import IsolationForest
from pymongo import MongoClient


MONGODB_URI = os.getenv(
    "MONGODB_URI",
    "mongodb://admin:securepass123@mongodb:27017/business_analytics?authSource=admin",
)


class AnomalyDetector:
    def __init__(self):
        self.client = None

    def _get_db(self):
        if not self.client:
            self.client = MongoClient(MONGODB_URI)
        return self.client["business_analytics"]

    def detect(self):
        """Detect anomalies using Isolation Forest algorithm."""
        try:
            db = self._get_db()
            collection = db["salesdatas"]

            # Get last 90 days
            ninety_days_ago = datetime.now() - timedelta(days=90)
            pipeline = [
                {"$match": {"date": {"$gte": ninety_days_ago}}},
                {
                    "$group": {
                        "_id": {
                            "$dateToString": {"format": "%Y-%m-%d", "date": "$date"}
                        },
                        "revenue": {"$sum": "$revenue"},
                        "orders": {"$sum": 1},
                        "avgOrderValue": {"$avg": "$revenue"},
                    }
                },
                {"$sort": {"_id": 1}},
            ]

            results = list(collection.aggregate(pipeline))

            if len(results) < 10:
                return {"anomalies": [], "message": "Insufficient data for anomaly detection"}

            df = pd.DataFrame(results)

            # Feature engineering
            features = df[["revenue", "orders", "avgOrderValue"]].values

            # Isolation Forest
            model = IsolationForest(contamination=0.1, random_state=42, n_estimators=100)
            predictions = model.fit_predict(features)

            # Extract anomalies
            anomalies = []
            mean_revenue = df["revenue"].mean()

            for idx, pred in enumerate(predictions):
                if pred == -1:  # Anomaly
                    row = df.iloc[idx]
                    deviation = (row["revenue"] - mean_revenue) / df["revenue"].std()
                    anomalies.append(
                        {
                            "date": row["_id"],
                            "revenue": round(float(row["revenue"])),
                            "orders": int(row["orders"]),
                            "expectedRevenue": round(mean_revenue),
                            "deviation": round(float(deviation), 2),
                            "type": "spike" if row["revenue"] > mean_revenue else "drop",
                            "severity": "high" if abs(deviation) > 2.5 else "medium",
                            "description": self._generate_description(
                                row, mean_revenue, deviation
                            ),
                        }
                    )

            return {
                "anomalies": anomalies,
                "totalDataPoints": len(df),
                "anomalyCount": len(anomalies),
                "anomalyRate": round(len(anomalies) / len(df) * 100, 1),
                "model": "IsolationForest",
                "source": "ai-service",
            }

        except Exception as e:
            return {"anomalies": [], "error": str(e), "source": "ai-service"}

    def _generate_description(self, row, mean, deviation):
        """Generate human-readable description for anomaly."""
        if deviation > 0:
            return (
                f"Revenue spike of ₹{round(float(row['revenue'])):,} detected on {row['_id']}. "
                f"This is {abs(round(float(deviation), 1))}x standard deviations above the average of ₹{round(mean):,}."
            )
        else:
            return (
                f"Revenue drop to ₹{round(float(row['revenue'])):,} detected on {row['_id']}. "
                f"This is {abs(round(float(deviation), 1))}x standard deviations below the average of ₹{round(mean):,}."
            )
