import mongoose from 'mongoose';
import { injectable } from 'tsyringe';
import StorageConversationModel, { IStorageConversation } from '../models/storageConversation.model';
import StorageRequestModel, { IStorageRequest, ICalculationResult } from '../models/storageRequest.model';
import { Item, ChatHistoryItem } from '../shared/types';

// Interface cho ngữ cảnh hội thoại, chứa mọi thứ cần thiết cho LLM
export interface ConversationContext {
    messages: ChatHistoryItem[];
    currentItems: Item[];
}

@injectable()
export class StorageConversationService {

    // --- Phương thức quản lý Hội thoại (storageConversations) ---

    async createNewConversation(userId: string, title?: string): Promise<IStorageConversation> {
        return StorageConversationModel.create({
            userId,
            conversationTitle: title || `Storage Chat - ${new Date().toLocaleString()}`
        });
    }

    async getConversationListForUser(userId: string, limit: number = 20) {
        const conversations = await StorageConversationModel.find({ userId })
            .sort({ lastActivity: -1 })
            .limit(limit)
            .select('_id conversationTitle lastActivity state.currentItems')
            .lean().exec();
        return conversations.map(c => ({ id: c._id.toString(), title: c.conversationTitle, lastActivity: c.lastActivity, itemCount: c.state.currentItems.length }));
    }

    // Lưu ý: getConversationContext đã bị loại bỏ để quay về với logic gốc
    // thay vào đó là getConversationHistory
    async getConversationHistory(conversationId: string, userId: string): Promise<ChatHistoryItem[] | null> {
        if (!mongoose.Types.ObjectId.isValid(conversationId)) {
            return null;
        }
        const conversation = await StorageConversationModel.findOne({ _id: conversationId, userId })
            .select('messages') // Chỉ lấy messages, giống hệt service gốc
            .lean()
            .exec();
        return conversation ? (conversation.messages as ChatHistoryItem[]) : null;
    }

    // =================================================================
    // <<< PHƯƠNG THỨC QUAN TRỌNG ĐÃ ĐƯỢC THÊM LẠI CHO ĐÚNG >>>
    // =================================================================
    /**
     * Cập nhật toàn bộ lịch sử tin nhắn của một cuộc hội thoại.
     * Tương đương với hàm trong service gốc của bạn.
     * @param conversationId ID của cuộc hội thoại.
     * @param userId ID của người dùng.
     * @param updatedHistory Mảng lịch sử tin nhắn mới.
     * @returns true nếu cập nhật thành công.
     */
    async updateConversationHistory(conversationId: string, userId: string, updatedHistory: ChatHistoryItem[]): Promise<boolean> {
        const result = await StorageConversationModel.updateOne(
            { _id: conversationId, userId },
            { $set: { messages: updatedHistory } }
        );
        return result.modifiedCount > 0;
    }
    // =================================================================

    async deleteConversation(conversationId: string, userId: string): Promise<boolean> {
        const result = await StorageConversationModel.deleteOne({ _id: conversationId, userId });
        if (result.deletedCount > 0) {
            await StorageRequestModel.deleteMany({ conversationId, userId });
        }
        return result.deletedCount === 1;
    }


    // --- Phương thức quản lý Kết quả Phân tích (storageRequests) ---

    /**
     * Lưu kết quả phân tích từ Python vào collection storageRequests.
     * @param userId ID người dùng
     * @param conversationId ID cuộc hội thoại
     * @param inputItems Danh sách các vật phẩm đã được gửi đi phân tích
     * @param result Kết quả tính toán trả về từ Python, khớp với ICalculationResult
     * @returns Document đã được lưu vào MongoDB
     */
    async saveAnalysisResult(
        userId: string,
        conversationId: string,
        inputItems: Item[],
        // <<< THAY ĐỔI: Sử dụng type ICalculationResult đã định nghĩa trong model >>>
        result: ICalculationResult
    ): Promise<IStorageRequest> {

        const conversation = await StorageConversationModel.findById(conversationId).select('conversationTitle').lean().exec();

        // Dữ liệu được truyền vào create() bây giờ hoàn toàn khớp với schema đã cập nhật
        return StorageRequestModel.create({
            userId,
            conversationId,
            requestTitle: conversation?.conversationTitle || `Analysis Result`,
            inputItems,
            result // Lưu trực tiếp đối tượng result mà không cần biến đổi
        });
    }

    async getAnalysisResult(requestId: string, userId: string): Promise<IStorageRequest | null> {
        if (!mongoose.Types.ObjectId.isValid(requestId)) {
            return null;
        }
        return StorageRequestModel.findOne({ _id: requestId, userId }).lean().exec();
    }

}