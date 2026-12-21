import { LLMService } from './service';

export interface SummarizationRequest {
  content: string;
  maxLength?: number;
  language?: string;
}

export interface SummarizationResponse {
  summary: string;
  originalLength: number;
  summaryLength: number;
  compressionRatio: number;
}

export class Summarizer {
  private llmService: LLMService;

  constructor() {
    this.llmService = new LLMService();
  }

  async summarize(request: SummarizationRequest): Promise<SummarizationResponse> {
    const maxLength = request.maxLength || 500;
    const language = request.language || 'en';

    try {
      // Validate input
      if (!request.content || request.content.trim().length === 0) {
        throw new Error('Content cannot be empty');
      }

      if (request.content.length < 50) {
        return {
          summary: request.content,
          originalLength: request.content.length,
          summaryLength: request.content.length,
          compressionRatio: 0
        };
      }

      // Use self-hosted LLM for summarization
      const summary = await this.llmService.generateSummary(
        request.content,
        maxLength,
        language
      );

      return {
        summary,
        originalLength: request.content.length,
        summaryLength: summary.length,
        compressionRatio: request.content.length > 0 
          ? Math.round((1 - summary.length / request.content.length) * 100) 
          : 0
      };
    } catch (error) {
      console.error('Error during summarization:', error);
      throw new Error(`Summarization failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async batchSummarize(requests: SummarizationRequest[]): Promise<SummarizationResponse[]> {
    const results: SummarizationResponse[] = [];
    
    for (const request of requests) {
      try {
        const result = await this.summarize(request);
        results.push(result);
      } catch (error) {
        console.error(`Error summarizing request ${JSON.stringify(request)}:`, error);
        // Add error result to maintain array length
        results.push({
          summary: `Error: ${error instanceof Error ? error.message : 'Unknown error'}`,
          originalLength: request.content.length,
          summaryLength: 0,
          compressionRatio: 0
        });
      }
    }

    return results;
  }
}