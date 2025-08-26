// src/chatbot/handlers/intentHandler.dependencies.ts
import { Socket } from 'socket.io';
import { Gemini } from '../gemini/gemini';
import { ConfigService } from '../../config/config.service';
import {
    StatusUpdate,
    ResultUpdate,
    ErrorUpdate,
    AgentId,
    ThoughtStep,
    AgentCardRequest,
    AgentCardResponse,
    ChatUpdate
} from '../shared/types';
import { GenerationConfig as SDKGenerationConfig } from '@google/genai';

export interface BaseIntentHandlerDeps {
    configService: ConfigService;
    allowedSubAgents: AgentId[];
    maxTurnsHostAgent: number;
}

export interface SubAgentHandlerCustomDeps extends BaseIntentHandlerDeps {
    geminiServiceForSubAgent: Gemini;
    subAgentGenerationConfig: SDKGenerationConfig;
}

export interface HostAgentHandlerCustomDeps extends BaseIntentHandlerDeps {
    geminiServiceForHost: Gemini;
    hostAgentGenerationConfig: SDKGenerationConfig;
    callSubAgentHandler: (
        requestCard: AgentCardRequest,
        parentHandlerId: string,
        socket: Socket
    ) => Promise<AgentCardResponse>;
}

export type SafeEmitFn = (
    eventName: 'status_update' | 'chat_result' | 'chat_error' | 'chat_update',
    data: StatusUpdate | ResultUpdate | ErrorUpdate | ChatUpdate,
    socket: Socket,
    handlerId: string,
    thoughtsRef?: ThoughtStep[],
) => boolean;