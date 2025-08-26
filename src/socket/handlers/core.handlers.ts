import { Socket, Server as SocketIOServer } from 'socket.io';
import { container } from 'tsyringe';

// --- Import các thành phần đã được cập nhật ---
import { StorageConversationService } from '../../chatbot/services/storageConversation.service';
import { registerStorageConversationHandlers } from './conversation.handler';
import { registerMessageHandlers } from './message.handler';
import { HandlerDependencies } from './handler.types';
import { ClientConversationMetadata, ErrorUpdate, WarningUpdate } from '../../chatbot/shared/types';
import { getErrorMessageAndStack } from '../../utils/errorUtils';

/**
 * Hằng số cho số lượng tin nhắn mặc định cần tải.
 */
const DEFAULT_HISTORY_LIMIT = 50;

/**
 * Đăng ký bộ handler cốt lõi cho một kết nối socket.
 * Hàm này thiết lập các dependency và ủy quyền cho các handler chuyên biệt.
 *
 * @param {SocketIOServer} io - Instance của Socket.IO server.
 * @param {Socket} socket - Instance của socket client đã kết nối.
 */
export const registerCoreHandlers = (
    io: SocketIOServer,
    socket: Socket
): void => {
    const socketId = socket.id;
    let storageConversationService: StorageConversationService;

    // 1. Khởi tạo service chính từ DI container
    try {
        storageConversationService = container.resolve(StorageConversationService);
    } catch (error: unknown) {
        const { message } = getErrorMessageAndStack(error);
        console.error(`[CoreHandler][${socketId}] Critical Error: Could not resolve StorageConversationService. This is a fatal server configuration issue.`, { error: message });
        socket.emit('critical_error', { message: "Server configuration error. Please try reconnecting later." });
        socket.disconnect(true);
        return;
    }

    // --- 2. Định nghĩa các hàm tiện ích chung ---

    const sendChatError = (logContext: string, message: string, step: string, details?: Record<string, any>): void => {
        console.error(`${logContext} Sending ERROR to client: ${message}`, { step, details });
        socket.emit('chat_error', { type: 'error', message, step, details } as ErrorUpdate);
    };

    const sendChatWarning = (logContext: string, message: string, step:string, details?: Record<string, any>): void => {
        console.warn(`${logContext} Sending WARNING to client: ${message}`, { step, details });
        socket.emit('chat_warning', { type: 'warning', message, step, details } as WarningUpdate);
    };

    const emitUpdatedConversationList = async (
        logContext: string,
        userIdToList: string,
        reason: string
    ): Promise<void> => {
        try {
            const updatedList = await storageConversationService.getConversationListForUser(userIdToList);
            socket.emit('conversation_list', updatedList as ClientConversationMetadata[]);
            console.log(`${logContext} Emitted updated conversation list. Reason: ${reason}`);
        } catch (error: unknown) {
            const { message } = getErrorMessageAndStack(error);
            console.error(`${logContext} Failed to fetch and emit updated conversation list.`, { error: message });
            // Không gửi lỗi về client vì đây là một tác vụ nền
        }
    };

    const ensureAuthenticated = (logContext: string, eventName: string): string | null => {
        const currentUserId = socket.data.userId as string | undefined;
        if (!currentUserId) {
            sendChatError(logContext, `Authentication required to process event '${eventName}'.`, 'auth_required', { event: eventName });
            return null;
        }
        return currentUserId;
    };

    // --- 3. Chuẩn bị đối tượng dependencies để truyền xuống ---
    const dependencies: HandlerDependencies = {
        io,
        socket,
        storageConversationService, // Sử dụng service mới
        get userId() { return socket.data.userId || 'Anonymous'; },
        socketId,
        sendChatError,
        sendChatWarning,
        emitUpdatedConversationList,
        ensureAuthenticated,
        DEFAULT_HISTORY_LIMIT,
    };

    // --- 4. Đăng ký các handler con ---
    console.log(`[CoreHandler][${socketId}] Registering sub-handlers for user: ${dependencies.userId}`);
    registerStorageConversationHandlers(dependencies);
    registerMessageHandlers(dependencies);
};