import mongoose, { Schema, Document, Model, Types } from 'mongoose';

// Interface vẫn được giữ lại để TypeScript kiểm tra kiểu
export interface IStorageConversation extends Document {
    _id: Types.ObjectId;
    userId: string;
    conversationTitle: string;
    messages: Array<any>;
    state: {
        status: 'collecting_items' | 'analysis_complete' | 'archived';
        currentItems: Array<{ name: string; width: number; height: number; depth: number; }>;
    };
    lastActivity: Date;
}

// *** SỬA LỖI BẰNG CÁCH ĐỊNH NGHĨA SCHEMA TRỰC TIẾP (INLINE) ***
const storageConversationSchema = new Schema<IStorageConversation>({
    userId: { type: String, required: true, index: true },
    conversationTitle: { type: String, trim: true, maxlength: 120, default: 'New Storage Chat' },
    messages: [{ // Mảng các tin nhắn
        _id: false,
        role: { type: String, required: true, enum: ['user', 'model'] },
        parts: [{ // Mảng các Part, định nghĩa đầy đủ
            _id: false,
            text: { type: String },
            inlineData: {
                mimeType: { type: String },
                data: { type: String }
            },
            fileData: {
                mimeType: { type: String },
                fileUri: { type: String }
            },
            functionCall: {
                name: { type: String },
                args: { type: Schema.Types.Mixed }
            },
            functionResponse: {
                name: { type: String },
                response: { type: Schema.Types.Mixed }
            }
        }],
        timestamp: { type: Date, default: Date.now },
        userFileInfo: [{
            _id: false,
            name: { type: String, required: true },
            size: { type: Number, required: true },
            type: { type: String, required: true },
            googleFileUri: { type: String, required: true },
        }],
        action: { type: Schema.Types.Mixed, default: undefined }

    }],
    state: {
        status: { type: String, default: 'collecting_items', enum: ['collecting_items', 'analysis_complete', 'archived'] },
        currentItems: [{ // Mảng các vật phẩm
            _id: false,
            name: { type: String, required: true },
            width: { type: Number, required: true },
            height: { type: Number, required: true },
            depth: { type: Number, required: true },
        }]
    },
    lastActivity: { type: Date, default: Date.now, index: true },
}, {
    timestamps: true,
    collection: 'storageConversations'
});

storageConversationSchema.pre('save', function (next) { this.lastActivity = new Date(); next(); });
storageConversationSchema.pre('findOneAndUpdate', function (next) { this.set({ lastActivity: new Date() }); next(); });

const StorageConversationModel: Model<IStorageConversation> = mongoose.model<IStorageConversation>('StorageConversation', storageConversationSchema);
export default StorageConversationModel;