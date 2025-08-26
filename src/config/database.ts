// src/config/database.ts
import 'reflect-metadata';
import { container } from 'tsyringe';
import mongoose from 'mongoose';
import { ConfigService } from './index';

// --- Resolve ConfigService Instance ---
const configService = container.resolve(ConfigService);
const MONGODB_URI = configService.mongodbUri;

if (!MONGODB_URI) {
    throw new Error("MONGODB_URI environment variable is not configured. Please check your .env file.");
}

export const connectDB = async (): Promise<void> => {
    try {
        await mongoose.connect(MONGODB_URI);
        mongoose.connection.on('error', (err: mongoose.Error) => { });
        mongoose.connection.on('disconnected', () => { });
    } catch (error: any) {
        throw error;
    }
};