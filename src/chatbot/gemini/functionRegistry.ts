import { Socket } from 'socket.io';
import { IFunctionHandler } from '../interface/functionHandler.interface';
import {
    FunctionHandlerInput,
    FunctionHandlerOutput,
    StatusUpdate,
    AgentId,
} from '../shared/types';
import { getErrorMessageAndStack } from '../../utils/errorUtils';

// === IMPORT CÁC HANDLERS ===
import { GetStorageRecommendationHandler } from '../handlers/getStorageRecommendation.handler'; // <<< 1. IMPORT HANDLER MỚI

// =================================================================
// ĐĂNG KÝ CÁC FUNCTION HANDLERS
// =================================================================

/**
 * The Function Registry maps function names (as understood by the LLM)
 * to their corresponding handler class instances.
 */
const functionRegistry: Record<string, IFunctionHandler> = {
    'get_storage_recommendation': new GetStorageRecommendationHandler(),
};


// =================================================================
// BỘ ĐIỀU PHỐI THỰC THI FUNCTION (Không thay đổi logic)
// =================================================================

/**
 * Looks up a function by name in the registry and executes its handler.
 * This acts as the central orchestrator for all tool/function calls initiated by the LLM.
 * @param functionCall - The function call object from the LLM.
 * @param callingAgentId - The ID of the agent that initiated the call.
 * @param handlerProcessId - A unique ID for this specific execution process.
 * @param onStatusUpdate - Callback to send real-time status updates.
 * @param socket - The client's socket instance.
 * @returns The result of the function execution, formatted for the LLM.
 */
export async function executeFunction(
    functionCall: { name: string; args: any },
    callingAgentId: AgentId,
    handlerProcessId: string,
    onStatusUpdate: (eventName: 'status_update', data: StatusUpdate) => boolean,
    socket: Socket,
    executionContext?: any
): Promise<FunctionHandlerOutput> {

    const functionName = functionCall.name;
    const args = functionCall.args || {};
    const socketId = socket.id;
    const userToken = executionContext?.userToken ?? (socket.data.token as string | null);

    const reportRegistryStep = (stepKey: string, message: string, details?: any): boolean => {
        const timestamp = new Date().toISOString();
        const statusUpdate: StatusUpdate = {
            type: 'status',
            step: stepKey,
            message,
            details,
            timestamp,
            agentId: callingAgentId,
        };
        return onStatusUpdate('status_update', statusUpdate);
    };

    // 1. Initial Status Update & Disconnect Check
    if (!reportRegistryStep('function_call_received', `Preparing to execute function: "${functionName}".`,
        { argsPreview: JSON.stringify(args).substring(0, 100) + '...' }
    )) {

        return {
            modelResponseContent: "Error: Could not execute function because the client disconnected.",
            frontendAction: undefined
        };
    }


    // 2. Tìm kiếm handler trong registry
    const handler = functionRegistry[functionName];

    // 3. Handle Unknown Function
    if (!handler) {
        const errorMsg = `Function "${functionName}" is not recognized or implemented in the registry.`;

        reportRegistryStep('unknown_function', `Error: ${errorMsg}`, { functionNameAttempted: functionName });
        return {
            modelResponseContent: `Error: ${errorMsg}`,
            frontendAction: undefined
        };
    }

    // 4. Thực thi handler đã tìm thấy
    try {
        const context: FunctionHandlerInput = {
            args: args,
            userToken: userToken,
            handlerId: handlerProcessId,
            socketId: socketId,
            onStatusUpdate: onStatusUpdate,
            socket: socket,
            functionName: functionName,
            agentId: callingAgentId,
        };
        const resultFromHandler: FunctionHandlerOutput = await handler.execute(context);
        const isErrorResult = resultFromHandler.modelResponseContent.toLowerCase().startsWith('error:');
        reportRegistryStep('function_result_processed',
            `Function handler for "${functionName}" completed${isErrorResult ? ' with error' : ''}.`,
            { success: !isErrorResult, resultPreview: resultFromHandler.modelResponseContent.substring(0, 100) + '...' }
        );
        return resultFromHandler;
    } catch (executionError: unknown) {
        // This catch block is for UNEXPECTED errors *during the execution of the handler itself*,
        // not for errors *returned by* the handler (which should be part of resultFromHandler.modelResponseContent).
        const { message: errorMessage, stack: errorStack } = getErrorMessageAndStack(executionError);


        reportRegistryStep('function_execution_critical_error',
            `System error during execution of function "${functionName}": ${errorMessage}`,
            { error: errorMessage, stackPreview: errorStack?.substring(0, 200) }
        );

        return {
            modelResponseContent: `Error: An unexpected system error occurred while trying to execute ${functionName}. (${errorMessage})`,
            frontendAction: undefined,
        };
    }
}