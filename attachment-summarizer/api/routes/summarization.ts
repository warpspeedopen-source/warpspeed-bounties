import express from 'express';
import { ApiServer } from '../server';

const router = express.Router();

// Submit a file for summarization
router.post('/submit', async (req, res) => {
  try {
    const { fileUrl, options } = req.body;
    
    if (!fileUrl) {
      return res.status(400).json({
        error: 'File URL is required',
        code: 'MISSING_FILE_URL'
      });
    }

    // Validate file URL format
    try {
      new URL(fileUrl);
    } catch {
      return res.status(400).json({
        error: 'Invalid file URL format',
        code: 'INVALID_FILE_URL'
      });
    }

    // Submit to processing queue
    const submission = await ApiServer.getInstance().submitForSummarization(fileUrl, options);
    
    res.status(202).json({
      message: 'File submitted for summarization',
      jobId: submission.id,
      status: 'queued',
      estimatedTime: submission.estimatedTime
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to submit file',
      code: 'SUBMISSION_FAILED'
    });
  }
});

// Check summarization status
router.get('/status/:jobId', async (req, res) => {
  try {
    const { jobId } = req.params;
    
    const status = await ApiServer.getInstance().getSummarizationStatus(jobId);
    
    if (!status) {
      return res.status(404).json({
        error: 'Job not found',
        code: 'JOB_NOT_FOUND'
      });
    }
    
    res.json({
      jobId,
      status: status.status,
      progress: status.progress,
      estimatedTime: status.estimatedTime,
      completedAt: status.completedAt,
      error: status.error
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to get status',
      code: 'STATUS_CHECK_FAILED'
    });
  }
});

// Get completed summary
router.get('/result/:jobId', async (req, res) => {
  try {
    const { jobId } = req.params;
    
    const result = await ApiServer.getInstance().getSummarizationResult(jobId);
    
    if (!result) {
      return res.status(404).json({
        error: 'Result not found',
        code: 'RESULT_NOT_FOUND'
      });
    }
    
    if (result.status !== 'completed') {
      return res.status(202).json({
        message: 'Summarization still in progress',
        status: result.status,
        progress: result.progress
      });
    }
    
    res.json({
      jobId,
      summary: result.summary,
      metadata: result.metadata,
      completedAt: result.completedAt,
      processingTime: result.processingTime
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to get result',
      code: 'RESULT_RETRIEVAL_FAILED'
    });
  }
});

// List recent jobs
router.get('/jobs', async (req, res) => {
  try {
    const { limit = 10, offset = 0 } = req.query;
    
    const jobs = await ApiServer.getInstance().listRecentJobs(
      parseInt(limit as string),
      parseInt(offset as string)
    );
    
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

// Cancel a pending job
router.delete('/cancel/:jobId', async (req, res) => {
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

export { router as summarizationRoutes };