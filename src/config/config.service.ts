// src/config/config.service.ts
import 'reflect-metadata';
import { singleton, autoInjectable } from 'tsyringe'; // Giữ autoInjectable nếu tất cả dependencies là injectable
import dotenv from 'dotenv';
import { z } from 'zod';
import { GenerationConfig as SDKGenerationConfig } from "@google/genai";

import { envSchema } from './schemas'; // Đảm bảo schema này bao gồm các biến môi trường mới cho tên file log
import { AppConfig } from './types';
import { AgentId } from '../chatbot/shared/types';

import { AppConfiguration } from './app.config';
import { GeminiBaseConfig } from './gemini-base.config';
import { ChatbotConfig } from './chatbot.config';

@singleton()
@autoInjectable()
export class ConfigService {
    public readonly rawConfig: AppConfig;

    private geminiBaseConfiguration: GeminiBaseConfig;
    private chatbotConfiguration: ChatbotConfig;
    public appConfiguration: AppConfiguration;

    constructor() {
        dotenv.config();

        try {
            const parsedEnv = envSchema.parse(process.env);


            this.rawConfig = {
                ...parsedEnv
            };

            if (!this.rawConfig.CORS_ALLOWED_ORIGINS || this.rawConfig.CORS_ALLOWED_ORIGINS.length === 0) {
                this.rawConfig.CORS_ALLOWED_ORIGINS = ['*'];
                console.log(`[ConfigService] INFO: CORS_ALLOWED_ORIGINS not set, defaulting to ['*'].`);
            }

            if (!this.rawConfig.ALLOWED_SUB_AGENTS || this.rawConfig.ALLOWED_SUB_AGENTS.length === 0) {
                console.warn("⚠️ WARN: ALLOWED_SUB_AGENTS not set or empty in .env, using default list.");
                this.rawConfig.ALLOWED_SUB_AGENTS = [
                    'ConferenceAgent'
                ] as AgentId[];
            }

            // Instantiate specialized config classes
            this.appConfiguration = new AppConfiguration(this.rawConfig);
            this.geminiBaseConfiguration = new GeminiBaseConfig(this.rawConfig);
            this.chatbotConfiguration = new ChatbotConfig(this.rawConfig);

            console.log("✅ Configuration loaded and validated successfully.");
            console.log(`   - NODE_ENV: ${this.nodeEnv}`);
            console.log(`   - Server Port: ${this.port}`);



            console.log(`   - Host Agent Model: ${this.geminiBaseConfiguration.hostAgentModelName}`);
            console.log(`   - Host Agent Config: ${JSON.stringify(this.hostAgentGenerationConfig)}`);
            console.log(`   - Sub Agent Model: ${this.geminiBaseConfiguration.subAgentModelName}`);
            console.log(`   - Sub Agent Config: ${JSON.stringify(this.subAgentGenerationConfig)}`);
            console.log(`   - Allowed Sub Agents: ${this.chatbotConfiguration.allowedSubAgents.join(', ')}`);
            console.log(`   - Max Turns Host Agent: ${this.chatbotConfiguration.maxTurnsHostAgent}`);
            console.log(`   - Primary Gemini API Key: ${this.rawConfig.GEMINI_API_KEY ? 'Set' : 'Not Set'}`);

        } catch (error) {
            if (error instanceof z.ZodError) {
                console.error("❌ Invalid environment variables (schema validation failed):", JSON.stringify(error.format(), null, 2));
            } else {
                console.error("❌ Unexpected error loading configuration:", error);
            }
            process.exit(1);
        }
    }

    // --- Delegated Getters and Properties from AppConfiguration ---
    get nodeEnv() { return this.appConfiguration.nodeEnv; }

    get port() { return this.appConfiguration.port; }
    get mongodbUri() { return this.appConfiguration.mongodbUri; }
    get corsAllowedOrigins() { return this.appConfiguration.corsAllowedOrigins; }


    get primaryGeminiApiKey(): string { return this.geminiBaseConfiguration.primaryApiKey; }
    get hostAgentGenerationConfig(): SDKGenerationConfig { return this.geminiBaseConfiguration.hostAgentGenerationConfig; }
    get subAgentGenerationConfig(): SDKGenerationConfig { return this.geminiBaseConfiguration.subAgentGenerationConfig; }
    get hostAgentModelName(): string { return this.geminiBaseConfiguration.hostAgentModelName; }
    get subAgentModelName(): string { return this.geminiBaseConfiguration.subAgentModelName; }
    get allowedSubAgents(): AgentId[] { return this.chatbotConfiguration.allowedSubAgents; }
    get maxTurnsHostAgent(): number { return this.chatbotConfiguration.maxTurnsHostAgent; }

}