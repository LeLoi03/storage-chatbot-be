// src/config/schemas.ts
import { z } from 'zod';
import { AgentId } from '../chatbot/shared/types';

// --- Helper Functions for Environment Variable Parsing ---
export const parseCommaSeparatedString = (key: string): (val: string | undefined) => string[] => (val: string | undefined): string[] => {
    if (!val) {
        console.warn(`[ConfigService] WARN: Environment variable '${key}' is not set or empty. Returning empty array.`);
        return [];
    }
    return val.split(',').map(item => item.trim()).filter(item => item !== '');
};

export const parseCommaSeparatedStringLowerCase = (key: string): (val: string | undefined) => string[] => (val: string | undefined): string[] => {
    if (!val) {
        console.warn(`[ConfigService] WARN: Environment variable '${key}' is not set or empty. Returning empty array.`);
        return [];
    }
    return val.split(',').map(item => item.trim().toLowerCase()).filter(item => item !== '');
};

export const parseAgentIdArray = (key: string): (val: string | undefined) => AgentId[] => (val: string | undefined): AgentId[] => {
    if (!val) {
        console.warn(`[ConfigService] WARN: Environment variable '${key}' is not set or empty. Returning empty array.`);
        return [];
    }
    return val.split(',').map(item => item.trim() as AgentId).filter(item => item !== '');
};

// --- Zod Schema Definition for Environment Variables ---
/**
 * Zod schema defining the structure and validation rules for environment variables.
 * Each property corresponds to an environment variable.
 */
export const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

    // --- General Server Configuration ---
    PORT: z.coerce.number().int().positive().default(3001),
    MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
    CORS_ALLOWED_ORIGINS: z.string().optional().transform(parseCommaSeparatedString('CORS_ALLOWED_ORIGINS')),

    // --- Gemini API General Configuration ---
    GEMINI_API_KEY: z.string().min(1, "GEMINI_API_KEY is required"),
    GEMINI_HOST_AGENT_MODEL_NAME: z.string().optional().default("gemini-2.5-flash"),
    GEMINI_HOST_AGENT_TEMPERATURE: z.coerce.number().min(0).max(2).default(1.0),
    GEMINI_HOST_AGENT_TOP_P: z.coerce.number().min(0).max(1).default(0.95),
    GEMINI_HOST_AGENT_TOP_K: z.coerce.number().int().positive().default(40),
    GEMINI_HOST_AGENT_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(8192),
    GEMINI_HOST_AGENT_RESPONSE_MIME_TYPE: z.string().optional(),
    GEMINI_SUB_AGENT_MODEL_NAME: z.string().optional().default("gemini-2.5-flash-lite-preview-06-17"),
    GEMINI_SUB_AGENT_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.7),
    GEMINI_SUB_AGENT_TOP_P: z.coerce.number().min(0).max(1).default(0.9),
    GEMINI_SUB_AGENT_TOP_K: z.coerce.number().int().positive().default(32),
    GEMINI_SUB_AGENT_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(4096),
    GEMINI_SUB_AGENT_RESPONSE_MIME_TYPE: z.string().optional(),
    ALLOWED_SUB_AGENTS: z.string().optional().transform(parseAgentIdArray('ALLOWED_SUB_AGENTS')),
    MAX_TURNS_HOST_AGENT: z.coerce.number().int().positive().default(6),

});
