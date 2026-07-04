require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const connectDB = require('./config/database');
const redis = require('./config/redis');
const autoSeed = require('./autoSeed');

const authRoutes = require('./routes/auth');
const analyticsRoutes = require('./routes/analytics');
const insightsRoutes = require('./routes/insights');
const productsRoutes = require('./routes/products');
const emailRoutes = require('./routes/email');
const { authenticate } = require('./middleware/auth');

const app = express();
const server = http.createServer(app);

// Socket.IO for real-time updates
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
});

// Security middleware
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(morgan('combined'));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: 'Too many requests, please try again later.' },
});
app.use('/api/', limiter);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'Business Dashboard API',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/analytics', authenticate, analyticsRoutes);
app.use('/api/insights', authenticate, insightsRoutes);
app.use('/api/products', authenticate, productsRoutes);
app.use('/api/email', authenticate, emailRoutes);

// WebSocket connections for real-time data
io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);

  // Send real-time KPI updates every 10 seconds
  const interval = setInterval(async () => {
    try {
      const SalesData = require('./models/SalesData');
      const latestSale = await SalesData.findOne().sort({ createdAt: -1 });
      if (latestSale) {
        socket.emit('realtime-update', {
          type: 'latest-sale',
          data: latestSale,
          timestamp: new Date().toISOString(),
        });
      }
    } catch (err) {
      // Silently handle errors in background updates
    }
  }, 10000);

  socket.on('disconnect', () => {
    clearInterval(interval);
    console.log(`Client disconnected: ${socket.id}`);
  });
});

// Start server
const PORT = process.env.PORT || 5001;

const startServer = async () => {
  await connectDB();
  await redis.connect();
  await autoSeed(); // Auto-seed if database is empty

  server.listen(PORT, () => {
    console.log(`
    ╔══════════════════════════════════════════════════╗
    ║  Business Dashboard API Server                   ║
    ║  Running on port: ${PORT}                          ║
    ║  Environment: ${process.env.NODE_ENV || 'development'}               ║
    ╚══════════════════════════════════════════════════╝
    `);
  });
};

startServer();

module.exports = { app, server, io };
