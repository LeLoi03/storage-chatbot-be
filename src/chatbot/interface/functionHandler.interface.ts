// src/chatbot/interface/functionHandler.interface.ts
import { FunctionHandlerInput, FunctionHandlerOutput } from '../shared/types';

export interface IFunctionHandler {
    execute(context: FunctionHandlerInput): Promise<FunctionHandlerOutput>;
}