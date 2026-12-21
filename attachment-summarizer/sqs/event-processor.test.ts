import { SQSClient } from 'aws-sdk';
import { EventProcessor } from './event-processor';
import { promises as fs } from 'fs';
import path from 'path';

// Mock AWS SQS
jest.mock('aws-sdk');
const MockedSQS = SQSClient as jest.MockedClass<typeof SQSClient>;
const mockedReceiveMessage = jest.fn();
const mockedDeleteMessage = jest.fn();

describe('EventProcessor', () => {
  let eventProcessor: EventProcessor;
  let mockSqs: jest.Mocked<SQSClient>;

  beforeEach(() => {
    MockedSQS.mockClear();
    mockSqs = new MockedSQS({ region: 'us-east-1' });
    (mockSqs.receiveMessage as jest.Mock).mockImplementation(mockedReceiveMessage);
    (mockSqs.deleteMessage as jest.Mock).mockImplementation(mockedDeleteMessage);
    
    eventProcessor = new EventProcessor(mockSqs, 'test-queue');
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('processMessages', () => {
    it('should process messages successfully', async () => {
      const mockMessages = [{
        MessageId: 'test-message-id',
        Body: JSON.stringify({
          attachmentId: 'test-123',
          fileName: 'test.pdf',
          fileSize: 1024,
          contentType: 'application/pdf'
        })
      }];

      mockedReceiveMessage.mockResolvedValue({
        Messages: mockMessages
      });

      mockedDeleteMessage.mockResolvedValue({});

      const result = await eventProcessor.processMessages();
      
      expect(result).toBe(true);
      expect(mockedReceiveMessage).toHaveBeenCalledWith({
        QueueUrl: 'test-queue',
        MaxNumberOfMessages: 10,
        WaitTimeSeconds: 20
      });
      expect(mockedDeleteMessage).toHaveBeenCalledWith({
        QueueUrl: 'test-queue',
        ReceiptHandle: mockMessages[0].ReceiptHandle
      });
    });

    it('should handle empty message queue', async () => {
      mockedReceiveMessage.mockResolvedValue({});

      const result = await eventProcessor.processMessages();
      
      expect(result).toBe(false);
      expect(mockedDeleteMessage).not.toHaveBeenCalled();
    });

    it('should handle malformed message body', async () => {
      const mockMessages = [{
        MessageId: 'test-message-id',
        Body: 'invalid-json'
      }];

      mockedReceiveMessage.mockResolvedValue({
        Messages: mockMessages
      });

      mockedDeleteMessage.mockResolvedValue({});

      const result = await eventProcessor.processMessages();
      
      expect(result).toBe(true);
      expect(mockedDeleteMessage).toHaveBeenCalled();
    });
  });

  describe('processSingleMessage', () => {
    it('should process attachment message correctly', async () => {
      const mockMessage = {
        MessageId: 'test-message-id',
        ReceiptHandle: 'test-receipt-handle',
        Body: JSON.stringify({
          attachmentId: 'test-123',
          fileName: 'test.pdf',
          fileSize: 1024,
          contentType: 'application/pdf'
        })
      };

      const result = await eventProcessor.processSingleMessage(mockMessage);
      
      expect(result).toBe(true);
      // Verify message was deleted
      expect(mockedDeleteMessage).toHaveBeenCalledWith({
        QueueUrl: 'test-queue',
        ReceiptHandle: mockMessage.ReceiptHandle
      });
    });
  });
});