import os
import numpy as np
import pandas as pd
from datetime import datetime, timedelta
from sklearn.linear_model import LinearRegression
from pymongo import MongoClient


MONGODB_URI = os.getenv(
    "MONGODB_URI",
    "mongodb://admin:securepass123@mongodb:27017/business_analytics?authSource=admin",
)


class PredictorService:
    def __init__(self):
        self.client = None

    def _get_db(self):
        if not self.client:
            self.client = MongoClient(MONGODB_URI)
        return self.client["business_analytics"]

    def forecast_sales(self, days=7):
        """Forecast future sales using Linear Regression on historical data."""
        try:
            db = self._get_db()
            collection = db["salesdatas"]

            # Get last 60 days of aggregated data
            sixty_days_ago = datetime.now() - timedelta(days=60)
            pipeline = [
                {"$match": {"date": {"$gte": sixty_days_ago}}},
                {
                    "$group": {
                        "_id": {
                            "$dateToString": {"format": "%Y-%m-%d", "date": "$date"}
                        },
                        "revenue": {"$sum": "$revenue"},
                        "orders": {"$sum": 1},
                    }
                },
                {"$sort": {"_id": 1}},
            ]

            results = list(collection.aggregate(pipeline))

            if len(results) < 7:
                return self._fallback_predictions(days)

            # Prepare data for linear regression
            df = pd.DataFrame(results)
            df["day_num"] = range(len(df))

            X = df[["day_num"]].values
            y = df["revenue"].values

            # Train model
            model = LinearRegression()
            model.fit(X, y)

            # Predict next N days
            predictions = []
            last_day = len(df)
            for i in range(days):
                future_day = np.array([[last_day + i]])
                predicted_revenue = max(0, model.predict(future_day)[0])
                date = datetime.now() + timedelta(days=i + 1)

                # Calculate confidence based on R² score
                r2_score = model.score(X, y)
                confidence = min(0.95, max(0.5, r2_score))

                predictions.append(
                    {
                        "date": date.strftime("%Y-%m-%d"),
                        "predictedRevenue": round(predicted_revenue),
                        "confidence": round(confidence, 3),
                        "lowerBound": round(predicted_revenue * 0.85),
                        "upperBound": round(predicted_revenue * 1.15),
                    }
                )

            return {
                "predictions": predictions,
                "model": "LinearRegression",
                "trainingDataPoints": len(df),
                "r2Score": round(float(model.score(X, y)), 4),
                "trend": "upward" if model.coef_[0] > 0 else "downward",
                "source": "ai-service",
            }

        except Exception as e:
            return self._fallback_predictions(days)

    def _fallback_predictions(self, days):
        """Generate simple predictions when insufficient data."""
        predictions = []
        base_revenue = 150000
        for i in range(days):
            date = datetime.now() + timedelta(days=i + 1)
            noise = np.random.normal(0, 0.1)
            predictions.append(
                {
                    "date": date.strftime("%Y-%m-%d"),
                    "predictedRevenue": round(base_revenue * (1 + noise)),
                    "confidence": 0.6,
                    "lowerBound": round(base_revenue * 0.8),
                    "upperBound": round(base_revenue * 1.2),
                }
            )
        return {"predictions": predictions, "model": "fallback", "source": "ai-service"}
