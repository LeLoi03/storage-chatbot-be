// src/chatbot/handlers/hostAgent.streaming.handler.ts
import { Socket } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import { Tool, Part, GenerateContentResponse, GenerateContentConfig, Content } from '@google/genai';
import { ChatHistoryItem, AgentId, ThoughtStep, StatusUpdate, ResultUpdate, ErrorUpdate, FrontendAction, ChatUpdate, AgentCardRequest, AgentCardResponse, OriginalUserFileInfo, OptimizationWeights } from '../shared/types';
import { getAgentLanguageConfig } from '../utils/languageConfig';
import { HostAgentHandlerCustomDeps } from './intentHandler.dependencies';

interface RouteToAgentArgs { targetAgent: string; taskDescription: string; }
function isRouteToAgentArgs(args: any): args is RouteToAgentArgs {
    if (typeof args !== 'object' || args === null) return false;
    return typeof args.targetAgent === 'string' && typeof args.taskDescription === 'string';
}

export async function handleStreaming(
    userInputParts: Part[],
    initialHistoryFromSocket: ChatHistoryItem[],
    socket: Socket,
    handlerId: string,
    deps: HostAgentHandlerCustomDeps,
    onActionGenerated?: (action: FrontendAction) => void,
    frontendMessageId?: string,
    originalUserFiles?: OriginalUserFileInfo[],
    optimizationWeights?: OptimizationWeights
): Promise<ChatHistoryItem[] | void> {
    const { geminiServiceForHost, hostAgentGenerationConfig, allowedSubAgents, maxTurnsHostAgent, callSubAgentHandler } = deps;
    const conversationIdForSubAgent = handlerId;

    const { systemInstructions, functionDeclarations } = getAgentLanguageConfig(
        'HostAgent'
    );
    const hostAgentTools: Tool[] = functionDeclarations.length > 0 ? [{ functionDeclarations }] : [];

    let completeHistoryToSave: ChatHistoryItem[] = [...initialHistoryFromSocket];
    let historyForApiCall: ChatHistoryItem[] = [];

    historyForApiCall.push(...initialHistoryFromSocket);

    const allThoughtsCollectedStreaming: ThoughtStep[] = [];
    let finalFrontendActionStreaming: FrontendAction | undefined = undefined;

    const currentUserTurn: ChatHistoryItem = {
        role: 'user',
        parts: userInputParts,
        timestamp: new Date(),
        uuid: frontendMessageId || `user-stream-${handlerId}-${Date.now()}`,
        userFileInfo: originalUserFiles && originalUserFiles.length > 0 ? originalUserFiles : undefined
    };

    if (currentUserTurn.parts.length > 0) {
        completeHistoryToSave.push(currentUserTurn);
    }

    const safeEmitStreaming = (
        eventName: 'status_update' | 'chat_update' | 'chat_result' | 'chat_error',
        data: StatusUpdate | ChatUpdate | ResultUpdate | ErrorUpdate
    ): boolean => {
        if (!socket.connected) return false;
        try {
            let dataToSend: any = { ...data };
            if (eventName === 'status_update' && data.type === 'status') {
                if (!data.agentId || data.agentId === 'HostAgent') {
                    allThoughtsCollectedStreaming.push({
                        step: data.step, message: data.message, agentId: 'HostAgent',
                        timestamp: (data as StatusUpdate).timestamp || new Date().toISOString(), details: (data as StatusUpdate).details
                    });
                }
                dataToSend.agentId = data.agentId || 'HostAgent';
            }
            if (eventName === 'chat_result' || eventName === 'chat_error') {
                dataToSend.thoughts = [...allThoughtsCollectedStreaming];
                if (eventName === 'chat_result' && finalFrontendActionStreaming) {
                    (dataToSend as ResultUpdate).action = finalFrontendActionStreaming;
                }
            }
            socket.emit(eventName, dataToSend);
            return true;
        } catch (error: any) {
            return false;
        }
    };

    const hostAgentStreamingStatusUpdateCallback = (eventName: 'status_update', data: StatusUpdate): boolean => {
        return safeEmitStreaming(eventName, { ...data, agentId: 'HostAgent' });
    };

    async function processAndEmitStream(
        stream: AsyncGenerator<GenerateContentResponse>,
    ): Promise<{ fullText: string; parts?: Part[] } | null> {
        let accumulatedText = "";
        let accumulatedParts: Part[] = [];

        if (!hostAgentStreamingStatusUpdateCallback('status_update', { type: 'status', step: 'streaming_response', message: 'Receiving response...' })) return null;

        try {
            for await (const chunk of stream) {

                const chunkText = chunk.text;
                if (chunkText !== undefined && chunkText !== null) {
                    accumulatedText += chunkText;
                    if (!safeEmitStreaming('chat_update', { type: 'partial_result', textChunk: chunkText })) return null;
                }
                const chunkParts = chunk.candidates?.[0]?.content?.parts;
                if (chunkParts) {
                    chunkParts.forEach(cp => {
                        if (cp.text && accumulatedParts.length > 0 && accumulatedParts[accumulatedParts.length - 1].text) {
                            accumulatedParts[accumulatedParts.length - 1].text += cp.text;
                        } else {
                            accumulatedParts.push(cp);
                        }
                    });
                }
            }
            if (accumulatedParts.length === 0 && accumulatedText) {
                accumulatedParts.push({ text: accumulatedText });
            }
            return { fullText: accumulatedText, parts: accumulatedParts };
        } catch (error: any) {
            if (socket.connected) {
                safeEmitStreaming('chat_error', { type: 'error', message: `Error processing stream: ${error.message}`, step: 'streaming_processing_error' });
            }
            return null;
        }
    }

    try {
        if (!hostAgentStreamingStatusUpdateCallback('status_update', { type: 'status', step: 'processing_input', message: 'Processing your request...' })) return completeHistoryToSave;

        let nextTurnInputForLlm: Part[] = userInputParts;
        let currentHostTurn = 1;

        while (currentHostTurn <= maxTurnsHostAgent) {

            const currentApiHistoryForThisCall = [...historyForApiCall];

            if (!hostAgentStreamingStatusUpdateCallback('status_update', { type: 'status', step: 'thinking', message: currentHostTurn > 1 ? `Continuing process (Turn ${currentHostTurn})...` : 'Thinking...' })) return completeHistoryToSave;

            const combinedConfig: GenerateContentConfig & { systemInstruction?: string | Part | Content; tools?: Tool[] } = {
                ...hostAgentGenerationConfig, systemInstruction: systemInstructions, tools: hostAgentTools
            };


            const hostAgentLLMResult = await geminiServiceForHost.generateStream(
                nextTurnInputForLlm,
                currentApiHistoryForThisCall,
                combinedConfig
            );

            if (currentHostTurn === 1) {
                if (currentUserTurn.parts.length > 0) {
                    historyForApiCall.push(currentUserTurn);
                }
            } else {
                const lastFunctionResponseTurnInComplete = completeHistoryToSave.find(
                    msg => msg.role === 'function' && msg.parts[0] === nextTurnInputForLlm[0]
                );
                if (lastFunctionResponseTurnInComplete) {
                    historyForApiCall.push(lastFunctionResponseTurnInComplete);
                }
            }

            if (hostAgentLLMResult.error) {
                safeEmitStreaming('chat_error', { type: 'error', message: hostAgentLLMResult.error, step: 'host_llm_error' });
                return completeHistoryToSave;
            } else if (hostAgentLLMResult.functionCall) {

                const functionCall = hostAgentLLMResult.functionCall;
                const modelUuid = uuidv4();
                const modelFunctionCallTurn: ChatHistoryItem = {
                    role: 'model', parts: [{ functionCall: functionCall }], uuid: modelUuid, timestamp: new Date()
                };
                completeHistoryToSave.push(modelFunctionCallTurn);
                historyForApiCall.push(modelFunctionCallTurn);

                let functionResponseContentPart: Part;
                if (functionCall.name === 'routeToAgent') {
                    if (isRouteToAgentArgs(functionCall.args)) {
                        const routeArgs = functionCall.args;
                        hostAgentStreamingStatusUpdateCallback('status_update', { type: 'status', step: 'routing_task', message: `Routing task to ${routeArgs.targetAgent}...`, details: routeArgs });

                        if (!allowedSubAgents.includes(routeArgs.targetAgent as AgentId)) {
                            functionResponseContentPart = {
                                functionResponse: { name: functionCall.name, response: { error: `Routing failed: Agent "${routeArgs.targetAgent}" is not allowed or supported.` } }
                            };
                        } else {
                            const requestCard: AgentCardRequest = {
                                taskId: uuidv4(),
                                conversationId: conversationIdForSubAgent,
                                senderAgentId: 'HostAgent',
                                receiverAgentId: routeArgs.targetAgent as AgentId,
                                timestamp: new Date().toISOString(),
                                taskDescription: routeArgs.taskDescription,
                                optimizationWeights: optimizationWeights
                            };
                            const subAgentResponse: AgentCardResponse = await callSubAgentHandler(requestCard, handlerId, socket);
                            if (subAgentResponse.thoughts) allThoughtsCollectedStreaming.push(...subAgentResponse.thoughts);

                            if (subAgentResponse.status === 'success') {
                                functionResponseContentPart = {
                                    functionResponse: { name: functionCall.name, response: { content: JSON.stringify(subAgentResponse.resultData || "Sub agent task completed.") } }
                                };
                                // =================================================================
                                // <<< THÊM MỚI: NHẬN ACTION TỪ SUB-AGENT >>>
                                // =================================================================
                                if (subAgentResponse.frontendAction) {
                                    finalFrontendActionStreaming = subAgentResponse.frontendAction;
                                    // Gọi callback nếu có, để các hệ thống khác có thể lắng nghe
                                    onActionGenerated?.(finalFrontendActionStreaming);
                                }
                                // =================================================================

                            } else {
                                functionResponseContentPart = {
                                    functionResponse: { name: functionCall.name, response: { error: subAgentResponse.errorMessage || `Error in ${routeArgs.targetAgent}.` } }
                                };
                            }
                        }
                    } else {
                        functionResponseContentPart = {
                            functionResponse: { name: functionCall.name, response: { error: "Routing failed: Invalid or missing arguments for routeToAgent." } }
                        };
                    }
                } else {
                    const errMsg = `Internal config error: HostAgent (streaming) cannot directly call '${functionCall.name}'.`;
                    functionResponseContentPart = {
                        functionResponse: { name: functionCall.name, response: { error: errMsg } }
                    };
                }

                const functionResponseUuid = uuidv4();
                const functionResponseTurn: ChatHistoryItem = {
                    role: 'function', parts: [functionResponseContentPart], uuid: functionResponseUuid, timestamp: new Date(),
                };
                completeHistoryToSave.push(functionResponseTurn);
                nextTurnInputForLlm = [functionResponseContentPart];
                currentHostTurn++;
                continue;
            } else if (hostAgentLLMResult.stream) {
                // <<< SỬA ĐỔI: Truyền stream vào hàm đã cập nhật >>>
                const streamOutput = await processAndEmitStream(hostAgentLLMResult.stream);

                if (streamOutput && socket.connected) {
                    const botMessageUuid = uuidv4();
                    const finalModelParts = streamOutput.parts && streamOutput.parts.length > 0 ? streamOutput.parts : [{ text: streamOutput.fullText }];
                    const finalModelTurn: ChatHistoryItem = {
                        role: 'model',
                        parts: finalModelParts,
                        uuid: botMessageUuid,
                        timestamp: new Date(),
                        // <<< THÊM MỚI: Gắn action vào tin nhắn để lưu vào DB >>>
                        action: finalFrontendActionStreaming
                    };
                    completeHistoryToSave.push(finalModelTurn);

                    const resultPayload: ResultUpdate = {
                        type: 'result',
                        message: streamOutput.fullText,
                        id: botMessageUuid,
                        // <<< THÊM MỚI: Gắn action vào event socket gửi về client >>>
                        action: finalFrontendActionStreaming
                    };
                    safeEmitStreaming('chat_result', resultPayload);
                    return completeHistoryToSave;
                } else {
                    if (socket.connected) safeEmitStreaming('chat_error', { type: 'error', message: 'Failed to process final stream response.', step: 'streaming_response_error' });
                    return completeHistoryToSave;
                }
            } else {
                safeEmitStreaming('chat_error', { type: 'error', message: 'Internal error: Unexpected AI response (streaming).', step: 'unknown_host_llm_status_stream' });
                return completeHistoryToSave;
            }
        }

        if (currentHostTurn > maxTurnsHostAgent) {
            safeEmitStreaming('chat_error', { type: 'error', message: 'Processing took too long or got stuck in a loop (streaming).', step: 'max_turns_exceeded_stream' });
        }
        return completeHistoryToSave;
    } catch (error: any) {
        const criticalErrorMsg = error instanceof Error ? error.message : "An unknown critical error occurred";
        if (socket.connected) safeEmitStreaming('chat_error', { type: "error", message: criticalErrorMsg, step: 'unknown_handler_error_stream' });
        return completeHistoryToSave;
    }
}