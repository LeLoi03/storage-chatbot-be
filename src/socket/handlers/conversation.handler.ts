import { HandlerDependencies } from './handler.types';
import { getErrorMessageAndStack } from '../../utils/errorUtils';

const CONVERSATION_HANDLER_NAME = 'StorageConversationHandler';

// =================================================================
// Định nghĩa các Interface và Type Guard cho Payload
// =================================================================

interface StartNewConversationPayload {
    title?: string;
}
function isStartNewConversationPayload(data: unknown): data is StartNewConversationPayload {
    return typeof data === 'object' && data !== null && (typeof (data as StartNewConversationPayload).title === 'string' || (data as StartNewConversationPayload).title === undefined);
}

interface LoadConversationPayload {
    conversationId: string;
}
function isLoadConversationPayload(data: unknown): data is LoadConversationPayload {
    return typeof data === 'object' && data !== null && typeof (data as LoadConversationPayload).conversationId === 'string';
}

interface DeleteConversationPayload {
    conversationId: string;
}
function isDeleteConversationPayload(data: unknown): data is DeleteConversationPayload {
    return typeof data === 'object' && data !== null && typeof (data as DeleteConversationPayload).conversationId === 'string';
}

// =================================================================
// Đăng ký các Handlers
// =================================================================

export const registerStorageConversationHandlers = (deps: HandlerDependencies): void => {
    const {
        socket,
        storageConversationService,
        socketId,
        sendChatError,
        emitUpdatedConversationList,
        ensureAuthenticated
    } = deps;

    const baseLogContext = `[${CONVERSATION_HANDLER_NAME}][${socketId}]`;

    /**
     * Bắt đầu một cuộc hội thoại lưu trữ mới.
     */
    socket.on('start_new_conversation', async (data: unknown) => {
        const eventName = 'start_new_conversation';
        const userId = ensureAuthenticated(`${baseLogContext}[${deps.userId}]`, eventName);
        if (!userId) return;
        const handlerLogContext = `${baseLogContext}[${userId}]`;

        const payload = isStartNewConversationPayload(data) ? data : {};

        try {
            const newConv = await storageConversationService.createNewConversation(userId, payload.title);
            console.log(`${handlerLogContext} New conversation started with ID: ${newConv._id}`);

            socket.emit('new_conversation_started', {
                conversationId: newConv._id.toString(),
                title: newConv.conversationTitle,
                lastActivity: newConv.lastActivity,
                currentState: newConv.state
            });
            await emitUpdatedConversationList(handlerLogContext, userId, 'new conversation started');
        } catch (error) {
            const { message } = getErrorMessageAndStack(error);
            sendChatError(handlerLogContext, `Could not start new conversation: ${message}`, 'new_conv_fail');
        }
    });

    /**
     * Lấy danh sách các cuộc hội thoại (metadata) cho người dùng hiện tại.
     */
    socket.on('get_initial_conversations', async () => {
        const eventName = 'get_initial_conversations';
        const userId = ensureAuthenticated(`${baseLogContext}[${deps.userId}]`, eventName);
        if (!userId) return;

        try {
            const list = await storageConversationService.getConversationListForUser(userId);
            socket.emit('conversation_list', list);
        } catch (error) {
            const { message } = getErrorMessageAndStack(error);
            sendChatError(`${baseLogContext}[${userId}]`, `Failed to get conversation list: ${message}`, 'list_fetch_fail');
        }
    });

    /**
        * Tải lịch sử tin nhắn của một cuộc hội thoại cụ thể.
        */
    socket.on('load_conversation', async (data: unknown) => {
        const eventName = 'load_conversation';
        const userId = ensureAuthenticated(`${baseLogContext}[${deps.userId}]`, eventName);
        if (!userId) return;
        const handlerLogContext = `${baseLogContext}[${userId}]`;

        if (!isLoadConversationPayload(data)) {
            return sendChatError(handlerLogContext, 'Invalid request: Missing conversationId.', 'invalid_payload_load');
        }

        try {
            // =================================================================
            // <<< SỬA LỖI: Gọi đúng hàm getConversationHistory >>>
            // =================================================================
            const messages = await storageConversationService.getConversationHistory(data.conversationId, userId);

            if (messages !== null) {
                // Chỉ gửi về messages, không có currentState nữa
                socket.emit('initial_history', {
                    conversationId: data.conversationId,
                    messages: messages
                });
            } else {
                sendChatError(handlerLogContext, 'Conversation not found or access denied.', 'conv_not_found');
            }
        } catch (error) {
            const { message } = getErrorMessageAndStack(error);
            sendChatError(handlerLogContext, `Error loading conversation: ${message}`, 'load_conv_fail');
        }
    });

    /**
     * Xóa một cuộc hội thoại và các kết quả phân tích liên quan.
     */
    socket.on('delete_conversation', async (data: unknown) => {
        const eventName = 'delete_conversation';
        const userId = ensureAuthenticated(`${baseLogContext}[${deps.userId}]`, eventName);
        if (!userId) return;
        const handlerLogContext = `${baseLogContext}[${userId}]`;

        if (!isDeleteConversationPayload(data)) {
            return sendChatError(handlerLogContext, 'Invalid request: Missing conversationId.', 'invalid_payload_delete');
        }

        try {
            const success = await storageConversationService.deleteConversation(data.conversationId, userId);
            if (success) {
                console.log(`${handlerLogContext} Deleted conversation ID: ${data.conversationId}`);
                socket.emit('conversation_deleted', { conversationId: data.conversationId });
                await emitUpdatedConversationList(handlerLogContext, userId, 'conversation deleted');
            } else {
                sendChatError(handlerLogContext, 'Could not delete conversation. Not found or no permission.', 'delete_fail_permission');
            }
        } catch (error) {
            const { message } = getErrorMessageAndStack(error);
            sendChatError(handlerLogContext, `Error deleting conversation: ${message}`, 'delete_conv_fail');
        }
    });
};