import 'reflect-metadata'; // QUAN TRỌNG: Phải là import đầu tiên
import './container'; // Khởi tạo IoC container
import { container } from 'tsyringe';
import { initLoaders } from './loaders';
import { ConfigService } from './config/config.service';
import http from 'http';
import mongoose from 'mongoose';


let configService: ConfigService;
let httpServer: http.Server;
let isShuttingDown = false;

async function startServer(): Promise<void> {
    try {
        // --- 1. Khởi tạo các Service Cốt lõi (Config và Logging phải đi trước) ---
        configService = container.resolve(ConfigService);

        // --- 3. Khởi tạo các Loaders (Database, Express, Socket.IO, Cron Jobs, etc.) ---
        const loaderResult = await initLoaders();
        httpServer = loaderResult.httpServer;

        // --- 4. Bắt đầu lắng nghe trên HTTP Server ---
        const port = configService.port;
        httpServer.listen(port, () => {
            const serverUrl = `http://localhost:${port}`;
            console.log(`🚀 Server sẵn sàng tại ${serverUrl}`);
        });

    } catch (error: any) {
        
        if (!isShuttingDown) {
            await gracefulShutdown('Initialization Error', error);
        } else {
            process.exit(1);
        }
    }
}


async function gracefulShutdown(signal: string, error?: Error | unknown): Promise<void> {
    const reason = error ? `lỗi (${error instanceof Error ? error.message : String(error)})` : `tín hiệu (${signal})`;
    isShuttingDown = true;

    let exitCode = error ? 1 : 0;
    const currentLogger = console;
    currentLogger.info(`[Shutdown] Nhận được ${reason}. Bắt đầu quá trình tắt an toàn...`);


    try {
        // --- Bước 1: Đóng HTTP Server ---
        if (httpServer && httpServer.listening) {
            currentLogger.info('[Shutdown] Đang đóng HTTP server...');
            await new Promise<void>((resolve) => {
                httpServer.close((err) => {
                    if (err) {
                        currentLogger.error('[Shutdown] Lỗi khi đóng HTTP server:', err);
                    } else {
                        currentLogger.info('[Shutdown] HTTP server đã đóng thành công.');
                    }
                    resolve();
                });
            });
        } else {
            currentLogger.info('[Shutdown] HTTP server không hoạt động. Bỏ qua việc đóng.');
        }

        // --- Bước 2: Đóng kết nối Database (MongoDB) ---
        try {
            if (mongoose.connection && mongoose.connection.readyState === 1) {
                currentLogger.info('[Shutdown] Đang đóng kết nối MongoDB...');
                await mongoose.connection.close();
                currentLogger.info('[Shutdown] Kết nối MongoDB đã đóng thành công.');
            } else {
                currentLogger.info('[Shutdown] Kết nối MongoDB không hoạt động. Bỏ qua việc đóng.');
            }
        } catch (dbErr: any) {
            currentLogger.error('[Shutdown] Lỗi khi đóng kết nối MongoDB:', dbErr);
            exitCode = 1;
        }

        // --- Bước 3: Thêm các tác vụ dọn dẹp khác tại đây ---
        currentLogger.info('[Shutdown] Đang thực thi các tác vụ dọn dẹp bổ sung...');
        // await someOtherCleanupFunction();
        currentLogger.info('[Shutdown] Các tác vụ dọn dẹp bổ sung đã hoàn tất.');

    } catch (cleanupError: any) {
        currentLogger.error('[Shutdown] Lỗi không mong muốn trong quá trình dọn dẹp:', cleanupError);
        exitCode = 1;
    } finally {
        // --- Bước cuối: Flush logs và thoát tiến trình ---
        currentLogger.info('[Shutdown] Đang thực hiện flush log lần cuối...');

        console.log(`[Shutdown] Quá trình tắt an toàn đã hoàn tất. Thoát ứng dụng với mã ${exitCode}.`);

        // Thoát tiến trình Node.js.
        process.exit(exitCode);
    }
}

// --- Đăng ký các trình lắng nghe sự kiện để tắt an toàn ---
const shutdownSignals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM'];

shutdownSignals.forEach((signal) => {
    process.on(signal, () => {
        gracefulShutdown(signal);
    });
});

process.on('uncaughtException', (err: Error, origin: string) => {
    const currentLogger = console;
    if (!isShuttingDown) {
        gracefulShutdown('uncaughtException', err);
    } else {
        currentLogger.warn('[Shutdown] Uncaught exception xảy ra trong quá trình đang tắt. Buộc thoát ngay lập tức.');
        process.exit(1);
    }
});

process.on('unhandledRejection', (reason: unknown, promise: Promise<any>) => {
    const currentLogger =  console;
    const error = reason instanceof Error ? reason : new Error(String(reason ?? 'Lý do unhandled rejection không xác định'));
    if (!isShuttingDown) {
        gracefulShutdown('unhandledRejection', error);
    } else {
        currentLogger.warn('[Shutdown] Unhandled rejection xảy ra trong quá trình đang tắt. Buộc thoát ngay lập tức.');
        process.exit(1);
    }
});

// --- Bắt đầu ứng dụng ---
startServer();