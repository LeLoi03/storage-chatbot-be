// src/socket/handlers/connection.handlers.ts
import { Socket, Server as SocketIOServer } from 'socket.io';
import { container } from 'tsyringe';
import { StorageConversationService } from '../../chatbot/services/storageConversation.service';
import { registerCoreHandlers } from './core.handlers';

// --- USER CỨNG ---
// Thông tin người dùng này sẽ được sử dụng khi backend nhận được token cứng
const HARDCODED_USER_INFO = {
    id: "hardcoded-user-01",
    email: "static.user@example.com",
    name: "Static User"
};
const HARDCODED_AUTH_TOKEN = "STATIC_FRONTEND_TOKEN_FOR_NODEJS_SERVER";


export const handleConnection = async (
    io: SocketIOServer,
    socket: Socket
): Promise<void> => {
    const socketId = socket.id;
    const storageConversationService = container.resolve(StorageConversationService);
    const token = socket.data.token as string | undefined;

    try {
        // Chỉ xử lý nếu token là token cứng hợp lệ
        if (token && token === HARDCODED_AUTH_TOKEN) {
            // Gán thông tin người dùng cứng vào socket.data
            const userInfo = HARDCODED_USER_INFO;
            socket.data.user = userInfo;
            socket.data.userId = userInfo.id;
            console.log(`[ConnectionHandler] Authenticated static user: ${userInfo.email} (ID: ${userInfo.id})`);

            // --- Đăng ký các handlers và gửi dữ liệu ban đầu (Logic giữ nguyên) ---
            registerCoreHandlers(io, socket);
            socket.emit('connection_ready', { userId: userInfo.id, email: userInfo.email });
            socket.emit('server_ready', { userId: userInfo.id });

            try {
                const conversationList = await storageConversationService.getConversationListForUser(userInfo.id);
                socket.emit('conversation_list', conversationList);
            } catch (listError: any) {
                socket.emit('chat_error', { type: 'warning', message: 'Could not load initial conversation list.', step: 'initial_list_fail' });
            }

        } else {
            // Nếu không có token hoặc token không hợp lệ (đã được middleware lọc)
            console.warn(`[ConnectionHandler] Connection rejected. No valid hardcoded token found.`);
            socket.emit('auth_error', { message: 'Authentication failed. Please provide the correct static token.' });
            socket.disconnect(true);
            return;
        }

        // --- Đăng ký các listeners chung (disconnect, error) ---
        socket.on('disconnect', (reason: string) => {
            console.log(`[ConnectionHandler] Socket ${socketId} disconnected. User: ${socket.data.userId || 'anonymous'}. Reason: ${reason}`);
        });
        socket.on('error', (err: Error) => {
            console.error(`[ConnectionHandler] Socket error for ${socketId}. User: ${socket.data.userId || 'anonymous'}. Error: ${err.message}`);
        });

    } catch (error: any) {
        console.error(`[ConnectionHandler] Critical error during connection setup for socket ${socketId}:`, error);
        socket.emit('server_error', { message: 'A critical server error occurred during connection setup.' });
        socket.disconnect(true);
    }
};