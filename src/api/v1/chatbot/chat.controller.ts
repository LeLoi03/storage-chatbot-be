// src/api/v1/chat/chat.controller.ts
import { Request, Response } from 'express';
import { container } from 'tsyringe';
import {
    GoogleGenAI,
    File as GoogleFileSDK,
    FileState,
    UploadFileParameters,
} from '@google/genai';
import { ConfigService } from '../../../config/config.service';
import { getErrorMessageAndStack } from '../../../utils/errorUtils';
import multer from 'multer';
import { File as NodeFile } from 'node:buffer';

const MAX_FILE_SIZE_MB = 50;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const MAX_TOTAL_FILES = 12;
interface UploadedFileResponse {
    name: string;           // Tên file gốc từ client (file.originalname)
    uri: string | undefined;            // URI từ Google File API (quan trọng nhất)
    mimeType: string;       // MimeType (ưu tiên từ Google, fallback từ client)
    size: number;           // Kích thước file gốc từ client (file.size)
    googleFileDisplayName?: string;
    googleFileName?: string; // Tên resource trên Google (vd: files/xxxx)
    googleFileState?: FileState;
    googleSizeBytes?: string; // Kích thước từ Google (là string)
}

// Interface cho file upload thành công (chỉ chứa các trường cần thiết cho client)
interface ClientReadyFilePartData {
    name: string;       // Tên file gốc
    uri: string;        // URI từ Google
    mimeType: string;   // MimeType
    size: number;       // Kích thước gốc
}


export class ChatController {
    private readonly configService: ConfigService;
    private genAI: GoogleGenAI;
    constructor() {
        this.configService = container.resolve(ConfigService);
        const apiKey = this.configService.primaryGeminiApiKey;
        if (!apiKey) {
            throw new Error('GEMINI_API_KEY is not configured.');
        }
        this.genAI = new GoogleGenAI({ apiKey });
    }

    public async handleFileUpload(req: Request, res: Response): Promise<void> {
        if (!req.files || (Array.isArray(req.files) && req.files.length === 0)) {
            res.status(400).json({ message: 'No files uploaded.' });
            return;
        }

        const files = req.files as Express.Multer.File[];
        const uploadPromises: Promise<UploadedFileResponse | null>[] = [];

        for (const file of files) {
            if (file.size > MAX_FILE_SIZE_BYTES) {
                uploadPromises.push(
                    Promise.resolve({
                        name: file.originalname,
                        uri: undefined,
                        mimeType: file.mimetype,
                        size: file.size,
                        googleFileState: FileState.FAILED,
                        googleFileDisplayName: 'File too large',
                        googleFileName: undefined,
                        googleSizeBytes: String(file.size),
                    })
                );
                continue;
            }
            uploadPromises.push(this.uploadFileToGoogle(file));
        }

        try {
            const results = await Promise.all(uploadPromises);
            const successfulUploads: ClientReadyFilePartData[] = results
                .filter((r): r is UploadedFileResponse => r !== null && r.uri !== undefined && r.uri !== '')
                .map(r => ({
                    name: r.name,
                    uri: r.uri!,
                    mimeType: r.mimeType,
                    size: r.size,
                }));

            if (successfulUploads.length === 0 && files.length > 0) {

                res.status(500).json({
                    message: 'Failed to upload any files to Google File API meaningfully or files were too large.',
                    files: results.filter(r => r !== null)
                });
                return;
            }
            if (successfulUploads.length < files.length) {

                res.status(207).json({
                    message: 'Some files were processed, some failed.',
                    files: results.filter(r => r !== null),
                    successfulFiles: successfulUploads
                });
                return;
            }


            res.status(200).json({
                message: 'All files uploaded successfully.',
                files: successfulUploads,
            });
        } catch (error) {
            const { message } = getErrorMessageAndStack(error);

            res.status(500).json({ message: 'An error occurred during file upload.', error: message });
        }
    }

    private async uploadFileToGoogle(
        file: Express.Multer.File,
    ): Promise<UploadedFileResponse | null> {
        try {
            const nodeJsFile = new NodeFile([file.buffer], file.originalname, { type: file.mimetype });
            const params: UploadFileParameters = {
                file: nodeJsFile as unknown as globalThis.Blob,
                config: {
                    displayName: file.originalname,
                    mimeType: file.mimetype,
                }
            };


            const googleFileResult: GoogleFileSDK = await this.genAI.files.upload(params);
            if (!googleFileResult.uri) {
                return {
                    name: file.originalname,
                    uri: undefined,
                    mimeType: googleFileResult.mimeType || file.mimetype,
                    size: file.size,
                    googleFileDisplayName: googleFileResult.displayName,
                    googleFileName: googleFileResult.name,
                    googleFileState: googleFileResult.state,
                    googleSizeBytes: googleFileResult.sizeBytes,
                };
            }

            return {
                name: file.originalname,
                uri: googleFileResult.uri,
                mimeType: googleFileResult.mimeType || file.mimetype,
                size: file.size,
                googleFileDisplayName: googleFileResult.displayName,
                googleFileName: googleFileResult.name,
                googleFileState: googleFileResult.state,
                googleSizeBytes: googleFileResult.sizeBytes,
            };
        } catch (error) {
            return {
                name: file.originalname,
                mimeType: file.mimetype,
                size: file.size,
                uri: undefined,
            };
        }
    }
}


export const filesUploadMiddleware = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_SIZE_BYTES }
}).array('files', MAX_TOTAL_FILES);