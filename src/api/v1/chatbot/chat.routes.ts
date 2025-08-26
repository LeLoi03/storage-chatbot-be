// src/api/v1/chat/chat.routes.ts
import { Router } from 'express';
import { container } from 'tsyringe';
import { ChatController, filesUploadMiddleware } from './chat.controller';

const createChatRouter = (): Router => {
    const router = Router();
    const chatController = container.resolve(ChatController);
    router.post(
        '/upload-files',
        filesUploadMiddleware,
        (req, res) => chatController.handleFileUpload(req, res)
    );
    return router;
};

export default createChatRouter;