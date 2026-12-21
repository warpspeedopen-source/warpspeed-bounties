import { Server } from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from '../config';
import { healthRoutes } from './routes/health';
import { summarizationRoutes } from './routes/summarization';
import { uploadRoutes } from './routes/upload';
import { statusRoutes } from './routes/status';
import { configRoutes } from './routes/config';

export class ApiServer {
  private static instance: ApiServer;
  private app: express.Application;
  private server: Server | null = null;

  public static getInstance(): ApiServer {
    if (!ApiServer.instance) {
      ApiServer.instance = new ApiServer();
    }
    return ApiServer.instance;
  }

  constructor() {
    this.app = express();
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  private setupMiddleware(): void {
    this.app.use(helmet());
    this.app.use(cors({
      origin: config.corsOrigins,
      credentials: true
    }));
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true }));
    
    // Request logging middleware
    this.app.use((req, res, next) => {
      console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
      next();
    });
  }

  private setupRoutes(): void {
    // Health check endpoints
    this.app.use('/health', healthRoutes);
    
    // Service endpoints
    this.app.use('/api/v1/summary', summaryRoutes);
    this.app.use('/api/v1/upload', uploadRoutes);
    this.app.use('/api/v1/status', statusRoutes);
    
    // Root endpoint
    this.app.get('/', (req, res) => {
      res.json({
        service: 'Node.js Attachment Summarizer',
        version: '1.0.0',
        status: 'running',
        endpoints: {
          health: '/health',
          summary: '/api/v1/summary',
          storage: '/api/v1/storage',
          monitoring: '/api/v1/monitoring'
        }
      });
    });
  }

  private setupErrorHandling(): void {
    // 404 handler
    this.app.use('*', (req, res) => {
      res.status(404).json({
        error: 'Not Found',
        message: `Route ${req.originalUrl} not found`
      });
    });

    // Global error handler
    this.app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
      console.error('API Error:', err);
      res.status(500).json({
        error: 'Internal Server Error',
        message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
      });
    });
  }

  public async start(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.server = this.app.listen(config.port, () => {
        console.log(`🚀 API Server running on port ${config.port}`);
        resolve();
      }).on('error', (err) => {
        console.error('Failed to start API server:', err);
        reject(err);
      });
    });
  }

  public async stop(): Promise<void> {
    return new Promise((resolve) => {
      if (this.server) {
        this.server.close(() => {
          console.log('🛑 API server stopped');
          resolve();
        });
      } else {
        resolve();
      }
    });
  }
}