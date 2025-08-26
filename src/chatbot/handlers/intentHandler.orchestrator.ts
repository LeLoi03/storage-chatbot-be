// src/chatbot/handlers/intentHandler.orchestrator.ts
import 'reflect-metadata';
import { container } from 'tsyringe';
import { Socket } from 'socket.io';
import { ChatHistoryItem, AgentId, AgentCardRequest, AgentCardResponse, OriginalUserFileInfo, FrontendAction, OptimizationWeights } from '../shared/types';
import { Gemini } from '../gemini/gemini';
import { ConfigService } from "../../config/config.service";
import { BaseIntentHandlerDeps, HostAgentHandlerCustomDeps, SubAgentHandlerCustomDeps } from './intentHandler.dependencies';
import { Part, GenerationConfig } from '@google/genai';
import { callSubAgent as callSubAgentActual } from './subAgent.handler';
import { handleStreaming as handleStreamingActual } from './hostAgent.streaming.handler';

let configService: ConfigService;
let MAX_TURNS_HOST_AGENT: number;
let ALLOWED_SUB_AGENTS: AgentId[];
let geminiApiKey: string;
let defaultHostAgentModelName: string;
let subAgentModelName: string | undefined;
let subAgentGenerationConfig: any;
let GEMINI_SERVICE_FOR_SUB_AGENT: Gemini;
let baseDependencies: BaseIntentHandlerDeps;
let subAgentHandlerDependencies: SubAgentHandlerCustomDeps;

try {
    configService = container.resolve(ConfigService);
    MAX_TURNS_HOST_AGENT = configService.maxTurnsHostAgent;
    ALLOWED_SUB_AGENTS = configService.allowedSubAgents;
    const key = configService.primaryGeminiApiKey;
    if (!key) {
        const errorMsg = "CRITICAL: GEMINI_API_KEY is not configured.";
        throw new Error(errorMsg);
    }
    geminiApiKey = key;
    defaultHostAgentModelName = configService.hostAgentModelName;
    subAgentModelName = configService.subAgentModelName;
    subAgentGenerationConfig = configService.subAgentGenerationConfig;
    GEMINI_SERVICE_FOR_SUB_AGENT = new Gemini(geminiApiKey, subAgentModelName || defaultHostAgentModelName);
    baseDependencies = {
        configService,
        allowedSubAgents: ALLOWED_SUB_AGENTS,
        maxTurnsHostAgent: MAX_TURNS_HOST_AGENT,
    };
    subAgentHandlerDependencies = {
        ...baseDependencies,
        geminiServiceForSubAgent: GEMINI_SERVICE_FOR_SUB_AGENT,
        subAgentGenerationConfig: subAgentGenerationConfig,
    };

} catch (err: unknown) {
    // Re-throw the error to be handled by the application's main error handler
    throw err;
}

const getHostAgentDependencies = (userSelectedModel?: "gemini-2.5-flash"): HostAgentHandlerCustomDeps => {
    const modelForHost = userSelectedModel || defaultHostAgentModelName;
    if (!modelForHost) {
        const errorMsg = "CRITICAL: No model specified for Host Agent (neither user-selected nor default in config).";
        throw new Error(errorMsg);
    }

    const geminiServiceForHost = new Gemini(geminiApiKey, modelForHost);

    let currentHostAgentGenerationConfig: GenerationConfig = { ...configService.hostAgentGenerationConfig };

    currentHostAgentGenerationConfig = {
        ...currentHostAgentGenerationConfig,
        thinkingConfig: {
            thinkingBudget: 2048,
        },
    };


    const boundCallSubAgentHandler = (
        requestCard: AgentCardRequest,
        parentHandlerId: string,
        socket: Socket
    ): Promise<AgentCardResponse> => {
        return callSubAgentActual(requestCard, parentHandlerId, socket, subAgentHandlerDependencies);
    };

    return {
        ...baseDependencies,
        geminiServiceForHost: geminiServiceForHost,
        hostAgentGenerationConfig: currentHostAgentGenerationConfig,
        callSubAgentHandler: boundCallSubAgentHandler,
    };
};

export async function handleStreaming(
    inputParts: Part[],
    currentHistoryFromSocket: ChatHistoryItem[],
    socket: Socket,
    handlerId: string,
    onActionGenerated?: (action: FrontendAction) => void,
    frontendMessageId?: string,
    originalUserFiles?: OriginalUserFileInfo[],
    optimizationWeights?: OptimizationWeights
): ReturnType<typeof handleStreamingActual> {
    const hostAgentDeps = getHostAgentDependencies();
    if (!hostAgentDeps) {
        const errorMsg = "[Orchestrator] ERROR: handleStreaming - hostAgentDependencies could not be initialized.";
        throw new Error(errorMsg);
    }

    return handleStreamingActual(
        inputParts,
        currentHistoryFromSocket,
        socket,
        handlerId,
        hostAgentDeps,
        onActionGenerated,
        frontendMessageId,
        originalUserFiles,
        optimizationWeights
    );
}