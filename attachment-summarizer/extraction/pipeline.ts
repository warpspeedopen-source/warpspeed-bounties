import { StorageService } from '../storage/storage-service';
import { ExtractedContent } from '../types/content';
import { PDFExtractor } from './pdf-extractor';
import { DocxExtractor } from './docx-extractor';
import { TextExtractor } from './text-extractor';
import { HtmlExtractor } from './html-extractor';

export class ContentExtractionPipeline {
  private storage: StorageService;
  private pdfExtractor: PDFExtractor;
  private docxExtractor: DocxExtractor;
  private textExtractor: TextExtractor;
  private htmlExtractor: HtmlExtractor;

  constructor(storage: StorageService) {
    this.storage = storage;
    this.pdfExtractor = new PDFExtractor();
    this.docxExtractor = new DocxExtractor();
    this.textExtractor = new TextExtractor();
    this.htmlExtractor = new HtmlExtractor();
  }

  async extractContent(objectId: string): Promise<ExtractedContent> {
    try {
      const fileUrl = await this.storage.getSignedUrl(objectId);
      const fileExtension = this.getFileExtension(objectId);
      
      let content: ExtractedContent;
      
      switch (fileExtension.toLowerCase()) {
        case 'pdf':
          content = await this.pdfExtractor.extract(fileUrl);
          break;
        case 'docx':
        case 'doc':
          content = await this.docxExtractor.extract(fileUrl);
          break;
        case 'txt':
          content = await this.textExtractor.extract(fileUrl);
          break;
        case 'html':
        case 'htm':
          content = await this.htmlExtractor.extract(fileUrl);
          break;
        default:
          throw new Error(`Unsupported file format: ${fileExtension}`);
      }

      return {
        objectId,
        fileExtension,
        extractedText: content.extractedText,
        metadata: content.metadata,
        extractedAt: new Date().toISOString(),
        extractionStatus: 'SUCCESS'
      };
    } catch (error) {
      return {
        objectId,
        fileExtension: this.getFileExtension(objectId),
        extractedText: '',
        metadata: {},
        extractedAt: new Date().toISOString(),
        extractionStatus: 'ERROR',
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  }

  private getFileExtension(objectId: string): string {
    const lastDot = objectId.lastIndexOf('.');
    return lastDot !== -1 ? objectId.slice(lastDot + 1) : '';
  }

  async batchExtract(objectIds: string[]): Promise<ExtractedContent[]> {
    const results: ExtractedContent[] = [];
    
    for (const objectId of objectIds) {
      const content = await this.extractContent(objectId);
      results.push(content);
    }
    
    return results;
  }
}