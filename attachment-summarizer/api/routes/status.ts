import express from 'express';
import { ApiServer } from '../server';

const router = express.Router();

// Get job status
router.get('/job/:jobId', async (req, res) => {
  try {
    const { jobId } = req.params;
    
    const jobStatus = await ApiServer.getInstance().getJobStatus(jobId);
    
    if (!jobStatus) {
      return res.status(404).json({
        error: 'Job not found',
        code: 'JOB_NOT_FOUND'
      });
    }
    
    res.json({
      jobId,
      status: jobStatus.status,
      progress: jobStatus.progress,
      message: jobStatus.message,
      createdAt: jobStatus.createdAt,
      updatedAt: jobStatus.updatedAt,
      estimatedCompletion: jobStatus.estimatedCompletion,
      fileUrl: jobStatus.fileUrl,
      metadata: jobStatus.metadata,
      error: jobStatus.error
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to get job status',
      code: 'JOB_STATUS_FAILED'
    });
  }
});

// List all jobs with optional filtering
router.get('/jobs', async (req, res) => {
  try {
    const { 
      status, 
      limit = 50, 
      offset = 0, 
      sortBy = 'createdAt', 
      sortOrder = 'desc' 
    } = req.query;
    
    const jobs = await ApiServer.getInstance().listJobs({
      status: status as string,
      limit: parseInt(limit as string),
      offset: parseInt(offset as string),
      sortBy: sortBy as string,
      sortOrder: sortOrder as 'asc' | 'desc'
    });
    
    res.json({
      jobs,
      total: jobs.length,
      limit: parseInt(limit as string),
      offset: parseInt(offset as string)
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to list jobs',
      code: 'JOB_LIST_FAILED'
    });
  }
});

// Cancel a job
router.post('/job/:jobId/cancel', async (req, res) => {
  try {
    const { jobId } = req.params;
    
    const success = await ApiServer.getInstance().cancelJob(jobId);
    
    if (!success) {
      return res.status(404).json({
        error: 'Job not found or cannot be cancelled',
        code: 'CANCEL_FAILED'
      });
    }
    
    res.json({
      message: 'Job cancelled successfully',
      jobId
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to cancel job',
      code: 'CANCEL_FAILED'
    });
  }
});

// Retry a failed job
router.post('/job/:jobId/retry', async (req, res) => {
  try {
    const { jobId } = req.params;
    
    const newJobId = await ApiServer.getInstance().retryJob(jobId);
    
    if (!newJobId) {
      return res.status(404).json({
        error: 'Job not found or cannot be retried',
        code: 'RETRY_FAILED'
      });
    }
    
    res.json({
      message: 'Job retried successfully',
      originalJobId: jobId,
      newJobId,
      status: 'queued'
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to retry job',
      code: 'RETRY_FAILED'
    });
  }
});

// Get system status
router.get('/system', async (req, res) => {
  try {
    const systemStatus = await ApiServer.getInstance().getSystemStatus();
    
    res.json({
      status: systemStatus.status,
      version: systemStatus.version,
      uptime: systemStatus.uptime,
      memoryUsage: systemStatus.memoryUsage,
      cpuUsage: systemStatus.cpuUsage,
      queueLength: systemStatus.queueLength,
      activeJobs: systemStatus.activeJobs,
      completedJobs: systemStatus.completedJobs,
      failedJobs: systemStatus.failedJobs,
      lastUpdated: systemStatus.lastUpdated
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to get system status',
      code: 'SYSTEM_STATUS_FAILED'
    });
  }
});

// Get queue statistics
router.get('/queue/stats', async (req, res) => {
  try {
    const queueStats = await ApiServer.getInstance().getQueueStats();
    
    res.json({
      totalJobs: queueStats.totalJobs,
      queuedJobs: queueStats.queuedJobs,
      processingJobs: queueStats.processingJobs,
      completedJobs: queueStats.completedJobs,
      failedJobs: queueStats.failedJobs,
      averageProcessingTime: queueStats.averageProcessingTime,
      jobsByStatus: queueStats.jobsByStatus,
      jobsByFileType: queueStats.jobsByFileType
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to get queue stats',
      code: 'QUEUE_STATS_FAILED'
    });
  }
});

export { router as statusRoutes };