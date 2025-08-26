import { HandlerDependencies } from './handler.types';
// Giả định rằng LLM Orchestrator của bạn được export từ đây
import { handleStreaming } from '../../chatbot/handlers/intentHandler.orchestrator';
import { SendMessageData, FrontendAction } from '../../chatbot/shared/types';
import { getErrorMessageAndStack } from '../../utils/errorUtils';

const MESSAGE_HANDLER_NAME = 'MessageHandler';

// Type guard để xác thực payload từ client (giữ nguyên)
function isSendMessageData(data: unknown): data is SendMessageData {
    return (
        typeof data === 'object' &&
        data !== null &&
        Array.isArray((data as SendMessageData).parts)
    );
}

export const registerMessageHandlers = (deps: HandlerDependencies): void => {
    const {
        socket,
        storageConversationService, // Sử dụng service mới
        socketId,
        sendChatError,
        sendChatWarning,
        emitUpdatedConversationList,
        ensureAuthenticated,
    } = deps;

    const baseLogContext = `[${MESSAGE_HANDLER_NAME}][${socketId}]`;

    /**
     * Lắng nghe sự kiện 'send_message'.
     * Luồng logic này được thiết kế để giống hệt với handler gốc của bạn.
     */
    socket.on('send_message', async (data: unknown) => {
        const eventName = 'send_message';

        // 1. Xác thực người dùng
        const userId = ensureAuthenticated(`${baseLogContext}[${deps.userId}]`, eventName);
        if (!userId) {
            return;
        }

        // 2. Xác thực payload
        if (!isSendMessageData(data)) {
            const errorMessage = 'Invalid message payload: Must be an object with a "parts" array.';
            console.error(`${baseLogContext}[${userId}] ${errorMessage}`, { payload: data });
            return sendChatError(`${baseLogContext}[${userId}]`, errorMessage, 'invalid_payload_message');
        }

        // 3. Chuẩn bị các biến cần thiết
        // =================================================================
        // <<< SỬA LỖI: Trích xuất `originalUserFiles` từ payload >>>
        // =================================================================
        console.log(data);
        const { parts, conversationId: payloadConvId, frontendMessageId, originalUserFiles, optimizationWeights } = data;
        const requestId = frontendMessageId || `${socketId.substring(0, 4)}-${Date.now()}`;
        const handlerLogContext = `${baseLogContext}[${userId}][Req:${requestId}]`;

        let targetConversationId = payloadConvId;
        let convLogContext = handlerLogContext;

        const handleAction = (action: FrontendAction | undefined) => { };

        try {
            // 4. Xác định hoặc tạo mới cuộc hội thoại
            if (!targetConversationId) {
                console.log(`${handlerLogContext} No conversationId provided, creating a new conversation.`);
                const newConv = await storageConversationService.createNewConversation(userId);
                targetConversationId = newConv._id.toString();
                convLogContext = `${handlerLogContext}[Conv:${targetConversationId}]`;

                socket.emit('new_conversation_started', {
                    conversationId: targetConversationId,
                    title: newConv.conversationTitle,
                    lastActivity: newConv.lastActivity,
                    currentState: newConv.state
                });
                await emitUpdatedConversationList(convLogContext, userId, 'new conversation from send_message');
            } else {
                convLogContext = `${handlerLogContext}[Conv:${targetConversationId}]`;
            }

            // 5. Lấy lịch sử hội thoại
            const currentHistory = await storageConversationService.getConversationHistory(targetConversationId, userId);
            if (currentHistory === null) {
                const errorMessage = 'Conversation not found or access denied.';
                console.error(`${convLogContext} ${errorMessage}`);
                return sendChatError(convLogContext, errorMessage, 'history_not_found_send');
            }

            // =======================================================================
            // GỌI ĐẾN LLM ORCHESTRATOR (LOGIC GỐC)
            // =======================================================================
            console.log(`${convLogContext} Delegating to LLM Orchestrator (handleStreaming)...`);
            const updatedHistory = await handleStreaming(
                parts,
                currentHistory,
                socket,
                requestId,
                handleAction,
                frontendMessageId,
                originalUserFiles,
                optimizationWeights
            );
            console.log(`${convLogContext} LLM Orchestrator finished processing.`);
            // =======================================================================

            // 7. Lưu lại lịch sử đã được cập nhật
            if (Array.isArray(updatedHistory)) {
                const updateSuccess = await storageConversationService.updateConversationHistory(
                    targetConversationId,
                    userId,
                    updatedHistory
                );

                if (updateSuccess) {
                    console.log(`${convLogContext} Successfully saved updated conversation history.`);
                    await emitUpdatedConversationList(convLogContext, userId, 'message processed and history saved');
                } else {
                    const warningMessage = 'Failed to save updated history to the database after AI processing.';
                    console.warn(`${convLogContext} ${warningMessage}`);
                    sendChatWarning(convLogContext, warningMessage, 'history_save_fail');
                }
            }
        } catch (handlerError: unknown) {
            const { message: errorMessage } = getErrorMessageAndStack(handlerError);
            const criticalErrorMsg = `A critical server error occurred in message handler: ${errorMessage}`;
            console.error(`${convLogContext} ${criticalErrorMsg}`, { error: handlerError });
            sendChatError(convLogContext, criticalErrorMsg, 'handler_exception');
        }
    });
};