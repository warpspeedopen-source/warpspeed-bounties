import express from 'express';
import multer from 'multer';
import { ApiServer } from '../server';

const router = express.Router();

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
  },
  fileFilter: (req, file, cb) => {
    // Check file type
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
      'text/html'
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only PDF, DOC, DOCX, TXT, and HTML files are allowed.'), false);
    }
  }
});

// Upload file endpoint
router.post('/file', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded',
        code: 'NO_FILE_UPLOADED'
      });
    }

    // Extract metadata from request
    const { options, metadata } = req.body;
    const originalName = req.file.originalname;
    const mimeType = req.file.mimetype;
    const size = req.file.size;
    const buffer = req.file.buffer;

    // Store file in temporary storage and get URL
    const fileUrl = await ApiServer.getInstance().storeFile(buffer, originalName, mimeType);
    
    // Submit for summarization
    const submission = await ApiServer.getInstance().submitForSummarization(fileUrl, {
      ...options,
      fileName: originalName,
      fileSize: size,
      mimeType
    }, metadata);

    res.status(202).json({
      message: 'File uploaded and submitted for summarization',
      fileId: submission.id,
      fileUrl,
      status: 'queued',
      estimatedTime: submission.estimatedTime,
      metadata: {
        fileName: originalName,
        fileSize: size,
        mimeType,
        uploadedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to upload file',
      code: 'UPLOAD_FAILED'
    });
  }
});

// Batch upload endpoint
router.post('/batch', upload.array('files', 10), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        error: 'No files uploaded',
        code: 'NO_FILES_UPLOADED'
      });
    }

    const { options, metadata } = req.body;
    const results = [];

    for (const file of req.files as Express.Multer.File[]) {
      try {
        const fileUrl = await ApiServer.getInstance().storeFile(file.buffer, file.originalname, file.mimetype);
        const submission = await ApiServer.getInstance().submitForSummarization(fileUrl, {
          ...options,
          fileName: file.originalname,
          fileSize: file.size,
          mimeType: file.mimetype
        }, metadata);

        results.push({
          success: true,
          fileId: submission.id,
          fileUrl,
          fileName: file.originalname,
          status: 'queued',
          estimatedTime: submission.estimatedTime
        });
      } catch (error) {
        results.push({
          success: false,
          fileName: file.originalname,
          error: error instanceof Error ? error.message : 'Failed to process file'
        });
      }
    }

    res.status(202).json({
      message: 'Batch upload completed',
      results,
      totalFiles: req.files.length,
      successful: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to process batch upload',
      code: 'BATCH_UPLOAD_FAILED'
    });
  }
});

// Get file information
router.get('/file/:fileId', async (req, res) => {
  try {
    const { fileId } = req.params;
    
    const fileInfo = await ApiServer.getInstance().getFileInfo(fileId);
    
    if (!fileInfo) {
      return res.status(404).json({
        error: 'File not found',
        code: 'FILE_NOT_FOUND'
      });
    }
    
    res.json({
      fileId,
      fileName: fileInfo.fileName,
      fileSize: fileInfo.fileSize,
      mimeType: fileInfo.mimeType,
      uploadedAt: fileInfo.uploadedAt,
      status: fileInfo.status
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to get file info',
      code: 'FILE_INFO_FAILED'
    });
  }
});

// Delete file
router.delete('/file/:fileId', async (req, res) => {
  try {
    const { fileId } = req.params;
    
    const success = await ApiServer.getInstance().deleteFile(fileId);
    
    if (!success) {
      return res.status(404).json({
        error: 'File not found or cannot be deleted',
        code: 'DELETE_FAILED'
      });
    }
    
    res.json({
      message: 'File deleted successfully',
      fileId
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to delete file',
      code: 'DELETE_FAILED'
    });
  }
});

export { router as uploadRoutes };