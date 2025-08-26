import { singleton } from 'tsyringe';
import path from 'path';
import { AppConfig } from './types';

@singleton()
export class AppConfiguration {
    public readonly nodeEnv: 'development' | 'production' | 'test';
    public readonly port: number;
    public readonly mongodbUri: string;
    public readonly corsAllowedOrigins: string[];
    constructor(private appConfig: AppConfig) {
        this.nodeEnv = appConfig.NODE_ENV;
        this.port = appConfig.PORT;
        this.mongodbUri = appConfig.MONGODB_URI;
        this.corsAllowedOrigins = appConfig.CORS_ALLOWED_ORIGINS!;
    }
}