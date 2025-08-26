import { Socket, Server as SocketIOServer } from 'socket.io';
import { StorageConversationService } from '../../chatbot/services/storageConversation.service';
/**
 * Defines the common dependencies that are passed to all Socket.IO sub-handlers.
 * This pattern helps centralize dependency management and ensures consistent access
 * to core services and utility functions across different handler modules for the
 * storage recommendation system.
 */
export interface HandlerDependencies {
    io: SocketIOServer;
    socket: Socket
    storageConversationService: StorageConversationService;
    userId: string;
    socketId: string;
    sendChatError: (logContext: string, message: string, step: string, details?: Record<string, any>) => void;
    sendChatWarning: (logContext: string, message: string, step: string, details?: Record<string, any>) => void;
    emitUpdatedConversationList: (logContext: string, userId: string, reason: string) => Promise<void>;
    ensureAuthenticated: (logContext: string, eventName: string) => string | null;
    DEFAULT_HISTORY_LIMIT: number;
}