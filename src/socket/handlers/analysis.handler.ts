// // src/socket/handler.ts
// import { HandlerDependencies } from './handler.types';
// import { executeGetStorageRecommendation } from '../../chatbot/services/getStorageRecommendation.service';
// import { Item } from '../../chatbot/shared/types';
// import { getErrorMessageAndStack } from '../../utils/errorUtils'; // Giả sử bạn có file này

// const ANALYSIS_HANDLER_NAME = 'AnalysisHandler';

// // Định nghĩa kiểu dữ liệu cho payload đến để code an toàn hơn
// interface ExecuteAnalysisPayload {
//     conversationId: string;
//     items: Item[];
//     frontendRequestId?: string; 
// }

// // Type guard để kiểm tra payload
// function isExecuteAnalysisPayload(data: unknown): data is ExecuteAnalysisPayload {
//     return (
//         typeof data === 'object' &&
//         data !== null &&
//         typeof (data as ExecuteAnalysisPayload).conversationId === 'string' &&
//         Array.isArray((data as ExecuteAnalysisPayload).items) &&
//         (data as ExecuteAnalysisPayload).items.length > 0
//     );
// }

// export const registerAnalysisHandlers = (deps: HandlerDependencies): void => {
//     const {
//         socket,
//         storageConversationService,
//         socketId,
//         sendChatError,
//         ensureAuthenticated
//     } = deps;

//     const baseLogContext = `[${ANALYSIS_HANDLER_NAME}][${socketId}]`;

//     /**
//      * Lắng nghe sự kiện được kích hoạt bởi client sau khi LLM ra quyết định function call.
//      * Handler này chịu trách nhiệm điều phối việc gọi API Python và lưu kết quả.
//      */
//     socket.on('execute_storage_analysis', async (data: unknown) => {
//         const eventName = 'execute_storage_analysis';
        
//         // 1. Xác thực người dùng
//         const userId = ensureAuthenticated(`${baseLogContext}[${deps.userId}]`, eventName);
//         if (!userId) {
//             // ensureAuthenticated đã tự gửi lỗi về client
//             return;
//         }

//         const handlerLogContext = `${baseLogContext}[${userId}]`;

//         // 2. Xác thực Payload đầu vào
//         if (!isExecuteAnalysisPayload(data)) {
//             const errorMessage = 'Invalid analysis request: Missing or invalid "conversationId" or "items" array.';
//             console.error(`${handlerLogContext} ${errorMessage}`, { payload: data });
//             return sendChatError(handlerLogContext, errorMessage, 'invalid_payload_analysis');
//         }

//         const { conversationId, items } = data;
//         const convLogContext = `${handlerLogContext}[Conv:${conversationId}]`;
        
//         console.log(`${convLogContext} Received request to execute storage analysis for ${items.length} items.`);

//         try {
//             // 3. Gửi trạng thái "đang xử lý" về cho client (tùy chọn nhưng rất hữu ích)
//             socket.emit('analysis_started', { conversationId });

//             // 4. Gọi service để thực hiện lệnh gọi API đến Python backend
//             console.log(`${convLogContext} Calling Python backend service...`);
//             const result = await executeGetStorageRecommendation(items);

//             // 5. Xử lý kết quả trả về
//             if (result.success && result.rawData) {
//                 console.log(`${convLogContext} Successfully received analysis from backend.`);
                
//                 // 6. Lưu kết quả thành công vào collection 'storageRequests'
//                 const savedRequest = await storageConversationService.saveAnalysisResult(
//                     userId,
//                     conversationId,
//                     items,
//                     result.rawData // rawData đã là object JSON được parse
//                 );
//                 console.log(`${convLogContext} Analysis result saved with ID: ${savedRequest._id.toString()}`);

//                 // 7. Gửi kết quả cuối cùng, hoàn chỉnh về cho client
//                 socket.emit('analysis_complete', {
//                     requestId: savedRequest._id.toString(),
//                     conversationId: conversationId,
//                     result: savedRequest.result
//                 });

//             } else {
//                 // Xử lý trường hợp API call thất bại
//                 const errorMessage = `Analysis failed: ${result.errorMessage || 'Unknown error from backend service.'}`;
//                 console.error(`${convLogContext} ${errorMessage}`);
//                 sendChatError(convLogContext, errorMessage, 'backend_api_fail');
//             }
//         } catch (error: unknown) {
//             // Xử lý các lỗi hệ thống nghiêm trọng (ví dụ: mất kết nối DB)
//             const { message: errorMessage } = getErrorMessageAndStack(error);
//             const criticalErrorMsg = `A critical server error occurred during analysis: ${errorMessage}`;
//             console.error(`${convLogContext} ${criticalErrorMsg}`, { error });
//             sendChatError(convLogContext, criticalErrorMsg, 'critical_analysis_error');
//         }
//     });
// };