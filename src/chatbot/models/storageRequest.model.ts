import mongoose, { Schema, Document, Model, Types } from 'mongoose';

// --- Định nghĩa các Interface con để TypeScript hiểu rõ cấu trúc ---

// Interface cho một vật phẩm đã được xếp
export interface IPlacedItem {
    name: string;
    position: number[];
    original_dimensions: number[];
    dimensions_after_rotation: number[];
    rotation_type: number;
}

// Interface cho một kế hoạch sắp xếp
export interface IPackingPlan {
    bin_dimensions: number[];
    placed_items: IPlacedItem[];
    unfitted_items: string[];
    volume_utilization: number;
}

// Interface cho toàn bộ kết quả từ Python
export interface ICalculationResult {
    recommended_subscription: '1m³' | '2m³' | 'Custom';
    custom_dimensions?: number[];
    possible_plans: IPackingPlan[];
}

// Interface cho Document chính trong MongoDB
export interface IStorageRequest extends Document {
    _id: Types.ObjectId;
    userId: string;
    conversationId: Types.ObjectId;
    requestTitle: string;
    inputItems: any[]; // Giữ nguyên để đơn giản
    result: ICalculationResult; // Sử dụng interface đã định nghĩa
    createdAt: Date;
}


// --- Định nghĩa Schema của Mongoose ---

// --- Định nghĩa Schema của Mongoose ---

// Schema cho một vật phẩm đã được xếp
const placedItemSchema = new Schema<IPlacedItem>(
    // Đối số 1: Định nghĩa các trường dữ liệu, khớp với Interface
    {
        name: { type: String, required: true },
        position: { type: [Number], required: true },
        original_dimensions: { type: [Number], required: true },
        dimensions_after_rotation: { type: [Number], required: true },
        rotation_type: { type: Number, required: true }
    },
    // Đối số 2: Các tùy chọn của Schema
    {
        _id: false 
    }
);

// Schema cho một kế hoạch sắp xếp
const packingPlanSchema = new Schema<IPackingPlan>(
    // Đối số 1: Định nghĩa các trường dữ liệu
    {
        bin_dimensions: { type: [Number], required: true },
        placed_items: [placedItemSchema], // Sử dụng schema con
        unfitted_items: { type: [String], required: true },
        volume_utilization: { type: Number, required: true }
    },
    // Đối số 2: Các tùy chọn của Schema
    {
        _id: false
    }
);

// ... (Áp dụng tương tự cho storageRequestSchema nếu cần)
// Schema chính cho StorageRequest
const storageRequestSchema = new Schema<IStorageRequest>({
    userId: { type: String, required: true, index: true },
    conversationId: { type: Schema.Types.ObjectId, ref: 'StorageConversation', required: true, index: true },
    requestTitle: { type: String, required: true, trim: true },
    inputItems: [{
        _id: false,
        name: { type: String, required: true },
        width: { type: Number, required: true },
        height: { type: Number, required: true },
        depth: { type: Number, required: true },
        weight: { type: Number },
        max_weight_on_top: { type: Number }
    }],
    // Schema cho toàn bộ kết quả
    result: {
        _id: false,
        recommended_subscription: { type: String, required: true, enum: ['1m³', '2m³', 'Custom'] },
        custom_dimensions: { type: [Number] },
        possible_plans: [packingPlanSchema] // Mảng các kế hoạch sắp xếp
    },
}, {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'storageRequests'
});

const StorageRequestModel: Model<IStorageRequest> = mongoose.model<IStorageRequest>('StorageRequest', storageRequestSchema);
export default StorageRequestModel;