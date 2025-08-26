// src/socket/middleware/socketAuth.middleware.ts
import { Socket } from 'socket.io';

interface ExtendedError extends Error {
    data?: {
        code: string;
        message: string;
    };
}

// Token cứng này phải khớp với token ở frontend
const HARDCODED_AUTH_TOKEN = "STATIC_FRONTEND_TOKEN_FOR_NODEJS_SERVER";

export const socketAuthMiddleware = (socket: Socket, next: (err?: ExtendedError) => void) => {
    const token = socket.handshake.auth.token as string | undefined;

    // Nếu không có token, hoặc token không khớp, ta vẫn có thể cho phép kết nối ẩn danh
    // hoặc từ chối. Ở đây, chúng ta sẽ đánh dấu là ẩn danh nếu không có token.
    if (!token) {
        socket.data.userId = null;
        socket.data.user = null;
        socket.data.token = null;
        console.log(`[AuthMiddleware] Connection attempt without token. Proceeding as anonymous.`);
        return next();
    }

    // Nếu có token, kiểm tra xem có phải là token cứng không
    if (token === HARDCODED_AUTH_TOKEN) {
        // Token hợp lệ, lưu nó vào socket.data để handler sau có thể sử dụng
        socket.data.token = token;
        socket.data.userId = null; // Sẽ được điền bởi connection.handler
        socket.data.user = null;   // Sẽ được điền bởi connection.handler
        console.log(`[AuthMiddleware] Valid hardcoded token received. Proceeding.`);
        return next();
    } else {
        // Nếu token không khớp, từ chối kết nối
        console.warn(`[AuthMiddleware] Invalid token received: ${token}`);
        const error: ExtendedError = new Error(`Authentication error: Invalid token.`);
        error.data = { code: 'AUTH_FAILED', message: 'The provided token is not valid.' };
        return next(error);
    }
};