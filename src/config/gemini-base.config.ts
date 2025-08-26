// src/config/gemini-base.config.ts
import { singleton } from 'tsyringe';
import { AppConfig } from './types';
import { GenerationConfig as SDKGenerationConfig } from "@google/genai";

@singleton()
export class GeminiBaseConfig {
    public readonly primaryApiKey: string;
    public readonly hostAgentModelName: string;
    public readonly hostAgentGenerationConfig: SDKGenerationConfig;
    public readonly subAgentModelName: string;
    public readonly subAgentGenerationConfig: SDKGenerationConfig;

    constructor(private appConfig: AppConfig) {
        this.primaryApiKey = appConfig.GEMINI_API_KEY;
        this.hostAgentModelName = appConfig.GEMINI_HOST_AGENT_MODEL_NAME!;
        this.hostAgentGenerationConfig = {
            temperature: appConfig.GEMINI_HOST_AGENT_TEMPERATURE,
            topP: appConfig.GEMINI_HOST_AGENT_TOP_P,
            topK: appConfig.GEMINI_HOST_AGENT_TOP_K,
            maxOutputTokens: appConfig.GEMINI_HOST_AGENT_MAX_OUTPUT_TOKENS,
            ...(appConfig.GEMINI_HOST_AGENT_RESPONSE_MIME_TYPE && {
                responseMimeType: appConfig.GEMINI_HOST_AGENT_RESPONSE_MIME_TYPE
            }),
        };

        this.subAgentModelName = appConfig.GEMINI_SUB_AGENT_MODEL_NAME!;
        this.subAgentGenerationConfig = {
            temperature: appConfig.GEMINI_SUB_AGENT_TEMPERATURE,
            topP: appConfig.GEMINI_SUB_AGENT_TOP_P,
            topK: appConfig.GEMINI_SUB_AGENT_TOP_K,
            maxOutputTokens: appConfig.GEMINI_SUB_AGENT_MAX_OUTPUT_TOKENS,
            ...(appConfig.GEMINI_SUB_AGENT_RESPONSE_MIME_TYPE && {
                responseMimeType: appConfig.GEMINI_SUB_AGENT_RESPONSE_MIME_TYPE
            }),
        };
    }
}