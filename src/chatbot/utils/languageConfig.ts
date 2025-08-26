import { FunctionDeclaration } from '@google/genai';
import { AgentId } from '../shared/types';
import { enHostAgentSystemInstructions, enStorageAgentSystemInstructions } from '../language';
import { enRouteToAgentDeclaration, enGetStorageRecommendationDeclaration } from '../language';

interface LanguageAgentConfig {
    systemInstructions: string;
    functionDeclarations: FunctionDeclaration[];
}

// --- Cấu trúc dữ liệu mới, rõ ràng hơn ---

const agentSystemInstructions: Record<AgentId, string> = {
    'HostAgent': enHostAgentSystemInstructions,
    'StorageAgent': enStorageAgentSystemInstructions,
};

const agentFunctionDeclarations: Record<AgentId, FunctionDeclaration[]> = {
    'HostAgent': [enRouteToAgentDeclaration],
    'StorageAgent': [enGetStorageRecommendationDeclaration]
};

const DEFAULT_AGENT_ID: AgentId = 'HostAgent';

/**
 * Lấy cấu hình system prompt và các công cụ cho một agent cụ thể.
 * Logic đã được đơn giản hóa để tránh lỗi.
 * @param agentId ID của agent cần lấy cấu hình.
 * @returns Cấu hình cho agent đó.
 */
export function getAgentLanguageConfig(
    agentId: AgentId = DEFAULT_AGENT_ID,
): LanguageAgentConfig {
    
    const systemInstructions = agentSystemInstructions[agentId];
    const functionDeclarations = agentFunctionDeclarations[agentId] || [];

    if (!systemInstructions) {
        console.error(`[languageConfig] CRITICAL: System instructions for agent "${agentId}" not found!`);
        return {
            systemInstructions: "You are a helpful assistant. An error occurred in your configuration.",
            functionDeclarations: []
        };
    }

    return {
        systemInstructions,
        functionDeclarations
    };
}