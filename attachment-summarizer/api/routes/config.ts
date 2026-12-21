import express from 'express';
import { ApiServer } from '../server';

const router = express.Router();

// Get API configuration
router.get('/', async (req, res) => {
  try {
    const config = await ApiServer.getInstance().getApiConfig();
    
    res.json({
      api: {
        version: config.version,
        name: config.name,
        description: config.description,
        baseUrl: config.baseUrl,
        maxFileSize: config.maxFileSize,
        supportedFileTypes: config.supportedFileTypes,
        timeout: config.timeout
      },
      features: {
        summarization: {
          enabled: config.features.summarization.enabled,
          models: config.features.summarization.models,
          maxTokens: config.features.summarization.maxTokens,
          temperature: config.features.summarization.temperature
        },
        storage: {
          provider: config.features.storage.provider,
          regions: config.features.storage.regions
        },
        queue: {
          maxSize: config.features.queue.maxSize,
          concurrency: config.features.queue.concurrency
        }
      },
      rateLimits: {
        upload: {
          requests: config.rateLimits.upload.requests,
          windowMs: config.rateLimits.upload.windowMs
        },
        summarize: {
          requests: config.rateLimits.summarize.requests,
          windowMs: config.rateLimits.summarize.windowMs
        },
        status: {
          requests: config.rateLimits.status.requests,
          windowMs: config.rateLimits.status.windowMs
        }
      },
      endpoints: {
        upload: {
          method: 'POST',
          path: '/api/v1/upload',
          description: 'Upload file for summarization'
        },
        summarize: {
          method: 'POST',
          path: '/api/v1/summarize',
          description: 'Start summarization process'
        },
        status: {
          method: 'GET',
          path: '/api/v1/status/:jobId',
          description: 'Get job status'
        },
        jobs: {
          method: 'GET',
          path: '/api/v1/jobs',
          description: 'List all jobs'
        },
        health: {
          method: 'GET',
          path: '/api/v1/health',
          description: 'Health check endpoint'
        },
        config: {
          method: 'GET',
          path: '/api/v1/config',
          description: 'Get API configuration'
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to get API configuration',
      code: 'CONFIG_GET_FAILED'
    });
  }
});

// Update API configuration (admin only)
router.put('/', async (req, res) => {
  try {
    const { 
      features, 
      rateLimits,
      maxFileSize,
      supportedFileTypes 
    } = req.body;
    
    const success = await ApiServer.getInstance().updateApiConfig({
      features,
      rateLimits,
      maxFileSize,
      supportedFileTypes
    });
    
    if (!success) {
      return res.status(400).json({
        error: 'Failed to update configuration',
        code: 'CONFIG_UPDATE_FAILED'
      });
    }
    
    res.json({
      message: 'Configuration updated successfully',
      updated: {
        features,
        rateLimits,
        maxFileSize,
        supportedFileTypes
      }
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to update configuration',
      code: 'CONFIG_UPDATE_FAILED'
    });
  }
});

// Get supported file types
router.get('/file-types', async (req, res) => {
  try {
    const fileTypes = await ApiServer.getInstance().getSupportedFileTypes();
    
    res.json({
      fileTypes,
      categories: {
        documents: ['pdf', 'doc', 'docx', 'txt', 'rtf'],
        presentations: ['ppt', 'pptx'],
        spreadsheets: ['xls', 'xlsx'],
        images: ['jpg', 'jpeg', 'png', 'gif', 'bmp'],
        web: ['html', 'htm', 'xml'],
        others: ['md', 'json', 'csv']
      },
      maxSize: 50 * 1024 * 1024, // 50MB
      totalTypes: fileTypes.length
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to get file types',
      code: 'FILE_TYPES_GET_FAILED'
    });
  }
});

// Get rate limit status for current client
router.get('/rate-limits', async (req, res) => {
  try {
    const rateLimitStatus = await ApiServer.getInstance().getRateLimitStatus(req.ip);
    
    res.json({
      ip: req.ip,
      limits: rateLimitStatus.limits,
      remaining: rateLimitStatus.remaining,
      resetTime: rateLimitStatus.resetTime,
      usage: rateLimitStatus.usage
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to get rate limit status',
      code: 'RATE_LIMIT_GET_FAILED'
    });
  }
});

// Reset rate limits (admin only)
router.post('/rate-limits/reset', async (req, res) => {
  try {
    const success = await ApiServer.getInstance().resetRateLimits(req.ip);
    
    if (!success) {
      return res.status(400).json({
        error: 'Failed to reset rate limits',
        code: 'RATE_LIMIT_RESET_FAILED'
      });
    }
    
    res.json({
      message: 'Rate limits reset successfully',
      ip: req.ip
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to reset rate limits',
      code: 'RATE_LIMIT_RESET_FAILED'
    });
  }
});

export { router as configRoutes };