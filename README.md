# Business Data Analysis and Dashboard Management System with AI-Powered Insights

> MBA Project at Sawant Infotech, Kolhapur — D.Y. Patil Agriculture & Technical University, Talsande

A full-stack real-time business analytics dashboard built with **Node.js**, **Python AI Service**, **MongoDB**, **Redis**, **Ollama TinyLlama LLM**, and **Docker**.

## Architecture

```
┌──────────────┐    ┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│   Frontend   │───▶│   Backend    │───▶│  AI Service  │───▶│   Ollama     │
│  (Nginx)     │    │  (Node.js)   │    │  (FastAPI)   │    │ (TinyLlama)  │
│  Port: 3000  │    │  Port: 5001  │    │  Port: 8000  │    │ Port: 11434  │
└──────────────┘    └──────┬───────┘    └──────┬───────┘    └──────────────┘
                           │                   │
                    ┌──────┴───────┐    ┌──────┴───────┐
                    │   MongoDB    │    │    Redis     │
                    │  Port: 27017 │    │  Port: 6379  │
                    └──────────────┘    └──────────────┘
```

## Features

- **Real-time Dashboard** with interactive charts (Chart.js)
- **AI-Powered Insights** — Trend analysis, anomaly detection, forecasting
- **LLM Integration** — Ollama TinyLlama (1.1B) for natural language business insights
- **Data Pipeline** — Automated data ingestion and processing
- **RESTful API** — CRUD operations for business data
- **Role-Based Access** — JWT authentication
- **Caching** — Redis for high-performance data retrieval (30-min LLM cache)
- **WebSocket** — Real-time data updates every 10 seconds
- **Responsive Design** — Works on desktop and mobile
- **Auto-Seeding** — 2,500+ dummy records seeded on first launch

## LLM-Powered Insights (Ollama TinyLlama)

| Feature | Description |
|---------|-------------|
| Business Deep Analysis | Full narrative with summary, findings, trends, recommendations |
| Sales Performance Narrative | Detailed analysis of sales patterns and improvement areas |
| Forecast Explanation | Human-readable interpretation of 7-day predictions |
| Anomaly Explanation | Natural language explanation of detected anomalies |
| Auto Health Check | Frontend detects model availability with one-click pull |

**How it works:**
1. **Ollama** container runs local LLM inference server
2. **ollama-init** container auto-pulls TinyLlama on first startup
3. **AI Service** (FastAPI) gathers analytics data, constructs prompts, sends to Ollama
4. **Backend** (Node.js) proxies requests with Redis caching (30-min TTL)
5. **Frontend** provides one-click buttons with loading states and fallbacks

## Quick Start

### Prerequisites
- Docker & Docker Compose installed
- Minimum **4GB free RAM** (for TinyLlama model)

### Run

```bash
cd business-dashboard
docker compose up --build
```

On first launch:
- Database auto-seeds with 365 days of dummy sales data
- `ollama-init` container pulls TinyLlama model (~637MB)

### Access

| Service | URL |
|---------|-----|
| Dashboard | http://localhost:3000 |
| Backend API | http://localhost:5001/api |
| AI Service (Swagger Docs) | http://localhost:8000/docs |
| Ollama API | http://localhost:11434 |

### Default Login
- **Email:** admin@sawantinfotech.com
- **Password:** Admin@123456

## API Endpoints

### Backend (`/api`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | User authentication |
| GET | `/api/analytics/kpis` | Dashboard KPIs |
| GET | `/api/analytics/sales` | Sales data |
| GET | `/api/analytics/revenue` | Revenue breakdown |
| GET | `/api/insights/predictions` | 7-day ML forecast |
| GET | `/api/insights/anomalies` | Detected anomalies |
| GET | `/api/insights/trends` | Trend analysis |
| GET | `/api/insights/summary` | AI summary |
| GET | `/api/insights/llm/health` | LLM model status |
| POST | `/api/insights/llm/pull-model` | Pull TinyLlama model |
| GET | `/api/insights/llm/business-insight` | LLM business analysis |
| GET | `/api/insights/llm/sales-analysis` | LLM sales narrative |
| GET | `/api/insights/llm/forecast-narrative` | LLM forecast explanation |
| POST | `/api/insights/llm/explain-anomaly` | LLM anomaly explanation |

### AI Service (Direct — Port 8000)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Service health + LLM status |
| GET | `/predict/sales` | Linear Regression forecast |
| GET | `/detect/anomalies` | Isolation Forest detection |
| GET | `/analyze/trends` | Statistical trend analysis |
| GET | `/generate/summary` | Business summary |
| GET | `/llm/health` | Ollama connection check |
| POST | `/llm/pull-model` | Pull model into Ollama |
| GET | `/llm/business-insight` | Auto-generated insight |
| GET | `/llm/sales-analysis` | Sales narrative |
| GET | `/llm/forecast-narrative` | Forecast narrative |
| POST | `/llm/explain-anomaly` | Anomaly explanation |

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | HTML5, CSS3, JavaScript, Chart.js 4.4, Socket.IO |
| Backend | Node.js 20, Express.js, JWT Auth, Socket.IO |
| AI/ML Service | Python 3.11, FastAPI, Scikit-learn, Pandas, NumPy |
| LLM | Ollama + TinyLlama 1.1B (local inference, httpx) |
| Database | MongoDB 7 |
| Cache | Redis 7 Alpine |
| Proxy | Nginx Alpine |
| DevOps | Docker, Docker Compose |

## Project Structure

```
business-dashboard/
├── docker-compose.yml
├── README.md
├── scripts/
│   └── init-ollama.sh
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   └── src/
│       ├── server.js
│       ├── autoSeed.js
│       ├── seed.js
│       ├── config/
│       │   ├── database.js
│       │   └── redis.js
│       ├── middleware/
│       │   └── auth.js
│       ├── models/
│       │   ├── User.js
│       │   └── SalesData.js
│       ├── routes/
│       │   ├── auth.js
│       │   ├── analytics.js
│       │   └── insights.js
│       └── data/
│           └── dummyData.js
├── ai-service/
│   ├── Dockerfile
│   ├── requirements.txt
│   └── app/
│       ├── main.py
│       └── services/
│           ├── predictor.py
│           ├── anomaly_detector.py
│           ├── trend_analyzer.py
│           └── ollama_llm.py        ← Ollama LLM integration
└── frontend/
    ├── Dockerfile
    ├── nginx.conf
    └── public/
        ├── index.html
        ├── css/
        │   └── styles.css
        └── js/
            ├── api.js
            ├── charts.js
            ├── app.js
            └── llm.js               ← LLM UI handlers
```

## Dummy Data

Auto-seeded on first startup:
- 20 products across 6 categories (Software Licenses, Data Analytics, AI Solutions, Cloud Services, Mobile Apps, Consulting)
- 20 client profiles (Enterprise, SMB, Startup segments)
- 365 days of sales data (~2,500+ records) normalized to ₹50 lakh annual revenue
- Seasonal patterns, regional distribution across Maharashtra, Karnataka, Tamil Nadu, Delhi NCR, Gujarat, and Rajasthan
- Multi-channel sales (Online, Direct, Partner, Retail)

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `MONGO_PASSWORD` | `securepass123` | MongoDB root password |
| `JWT_SECRET` | `your-super-secret-jwt-key` | JWT signing key |
| `OLLAMA_BASE_URL` | `http://ollama:11434` | Ollama API URL |
| `OLLAMA_MODEL` | `tinyllama` | LLM model name |

## Docker Services (7 containers)

| Service | Container | Image |
|---------|-----------|-------|
| MongoDB | dashboard-mongodb | mongo:7 |
| Redis | dashboard-redis | redis:7-alpine |
| Backend | dashboard-backend | Custom (Node.js 20) |
| AI Service | dashboard-ai-service | Custom (Python 3.11) |
| Ollama | dashboard-ollama | ollama/ollama:latest |
| Ollama Init | dashboard-ollama-init | curlimages/curl:latest |
| Frontend | dashboard-frontend | Custom (Nginx Alpine) |

## Author

**Sawant Infotech, Kolhapur**  
MBA Project — D.Y. Patil Agriculture & Technical University, Talsande


cd c:\project_doc\business-dashboard
copy .env.example .env
docker-compose up --build
docker exec dashboard-backend node src/seed.js


Then open http://localhost:3000 — Login: admin@sawantinfotech.com / Admin@123456


