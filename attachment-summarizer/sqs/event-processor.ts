import { SQSClient, ReceiveMessageCommand, DeleteMessageCommand } from '@aws-sdk/client-sqs';
import { logger } from '../utils/logger';
import { processAttachment } from '../services/attachment-processor';

interface SQSMessage {
  MessageId: string;
  ReceiptHandle: string;
  Body: string;
}

export class SQSEventProcessor {
  private sqsClient: SQSClient;
  private queueUrl: string;
  private maxMessages: number;
  private waitTimeSeconds: number;

  constructor(queueUrl: string) {
    this.sqsClient = new SQSClient({ region: process.env.AWS_REGION || 'us-east-1' });
    this.queueUrl = queueUrl;
    this.maxMessages = parseInt(process.env.SQS_MAX_MESSAGES || '10');
    this.waitTimeSeconds = parseInt(process.env.SQS_WAIT_TIME_SECONDS || '20');
  }

  async startProcessing(): Promise<void> {
    logger.info('Starting SQS event processor', { 
      queueUrl: this.queueUrl,
      maxMessages: this.maxMessages,
      waitTimeSeconds: this.waitTimeSeconds 
    });

    try {
      await this.processMessages();
    } catch (error) {
      logger.error('Error in SQS event processor', { error: error instanceof Error ? error.message : error });
      throw error;
    }
  }

  private async processMessages(): Promise<void> {
    while (true) {
      try {
        const receiveCommand = new ReceiveMessageCommand({
          QueueUrl: this.queueUrl,
          MaxNumberOfMessages: this.maxMessages,
          WaitTimeSeconds: this.waitTimeSeconds,
          AttributeNames: ['All'],
          MessageAttributeNames: ['All']
        });

        const response = await this.sqsClient.send(receiveCommand);
        const messages = response.Messages;

        if (!messages || messages.length === 0) {
          await new Promise(resolve => setTimeout(resolve, 1000));
          continue;
        }

        logger.info('Received messages from SQS', { messageCount: messages.length });

        const processingPromises = messages.map(message => this.processSingleMessage(message));
        await Promise.all(processingPromises);
      } catch (error) {
        logger.error('Error receiving messages from SQS', { error: error instanceof Error ? error.message : error });
        await new Promise(resolve => setTimeout(resolve, 5000));
      }
    }
  }

  private async processSingleMessage(message: SQSMessage): Promise<void> {
    try {
      logger.info('Processing SQS message', { messageId: message.MessageId });

      const messageData = JSON.parse(message.Body);
      const attachmentData = {
        messageId: message.MessageId,
        emailId: messageData.emailId || message.MessageId,
        attachmentId: messageData.attachmentId,
        fileName: messageData.fileName,
        fileSize: messageData.fileSize,
        contentType: messageData.contentType,
        storagePath: messageData.storagePath,
        bucket: messageData.bucket,
        objectKey: messageData.objectKey,
        receivedAt: messageData.receivedAt || new Date().toISOString(),
        metadata: messageData.metadata || {}
      };

      await processAttachment(attachmentData);

      await this.deleteMessage(message.ReceiptHandle);
      logger.info('Successfully processed attachment', { 
        messageId: message.MessageId,
        attachmentId: attachmentData.attachmentId 
      });

    } catch (error) {
      logger.error('Error processing SQS message', { 
        messageId: message.MessageId,
        error: error instanceof Error ? error.message : error 
      });

      if (error instanceof Error && error.message.includes('retries')) {
        await this.deleteMessage(message.ReceiptHandle);
      }
    }
  }

  private async deleteMessage(receiptHandle: string): Promise<void> {
    try {
      const deleteCommand = new DeleteMessageCommand({
        QueueUrl: this.queueUrl,
        ReceiptHandle: receiptHandle
      });

      await this.sqsClient.send(deleteCommand);
    } catch (error) {
      logger.error('Error deleting message from SQS', { 
        receiptHandle,
        error: error instanceof Error ? error.message : error 
      });
      throw error;
    }
  }
}

export const sqsEventProcessor = new SQSEventProcessor(
  process.env.SQS_QUEUE_URL || process.env.ATTACHMENT_QUEUE_URL || ''
);