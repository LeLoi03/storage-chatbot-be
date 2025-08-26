import { executeGetStorageRecommendation } from '../services/getStorageRecommendation.service';
import { IFunctionHandler } from '../interface/functionHandler.interface';
import {
    FunctionHandlerInput,
    FunctionHandlerOutput,
    StatusUpdate,
    ThoughtStep,
    Item,
    FrontendAction,
    StorageRecommendationPayload,
    OptimizationWeights,
} from '../shared/types';
import { ICalculationResult, IPackingPlan, IPlacedItem } from '../models/storageRequest.model';
import { getErrorMessageAndStack } from '../../utils/errorUtils';

// Import both summary generators from the interpreter utility file.
import { generateLLMSummaryFromCalculation, generateNoSolutionSummary } from '../utils/packingPlanInterpreter';

/**
 * Function Handler responsible for calling the Python API to get a storage recommendation.
 * It takes a list of items and optional weights, calls the service, interprets the result,
 * and formats the data for the LLM Orchestrator and the frontend.
 */
export class GetStorageRecommendationHandler implements IFunctionHandler {
    /**
     * Executes the storage recommendation logic.
     * @param context - The input context containing function arguments and callbacks.
     * @returns A promise that resolves to the function's output, including a response for the LLM and a potential frontend action.
     */
    async execute(context: FunctionHandlerInput): Promise<FunctionHandlerOutput> {
        const {
            args,
            onStatusUpdate,
            agentId
        } = context;

        const items = args?.items as Item[] | undefined;
        const optimizationWeights = args?.optimizationWeights as OptimizationWeights | undefined;

        const dataType = "storage recommendation";
        const localThoughts: ThoughtStep[] = [];

        /**
         * A helper function to report a step in the process. It creates a thought
         * and sends a status update if the callback is provided.
         * @param step - A machine-readable identifier for the step (e.g., 'validating_args').
         * @param message - A human-readable message describing the step.
         * @param details - An optional object with additional context.
         */
        const reportStep = (step: string, message: string, details?: object): void => {
            const timestamp = new Date().toISOString();
            const thought: ThoughtStep = { step, message, details, timestamp, agentId };
            localThoughts.push(thought);

            if (onStatusUpdate) {
                const statusData: StatusUpdate = { type: 'status', step, message, details, timestamp, agentId };
                onStatusUpdate('status_update', statusData);
            }
        };

        try {
            reportStep('validating_function_args', `Validating arguments for getting ${dataType}...`, { args });
            if (!items || !Array.isArray(items) || items.length === 0) {
                const errorMsg = "Missing or empty 'items' array in function arguments.";
                reportStep('function_error', `Invalid arguments: ${errorMsg}`, { error: errorMsg, args });
                return {
                    modelResponseContent: `Error: ${errorMsg} Please provide a list of items to analyze.`,
                    thoughts: localThoughts
                };
            }

            const itemCount = items.length;
            reportStep(
                'retrieving_info',
                `Requesting ${dataType} for ${itemCount} items...`,
                { dataType, itemCount, optimizationWeights }
            );

            // Call the service that communicates with the Python backend.
            const apiResult = await executeGetStorageRecommendation(items, optimizationWeights);

            let modelResponseContent: string;
            let frontendAction: FrontendAction = undefined;

            if (apiResult.success && apiResult.rawData) {
                reportStep('api_call_success', `API call succeeded.`);

                if (typeof apiResult.rawData !== 'object' || apiResult.rawData === null) {
                    throw new Error('API call was successful but rawData is not a valid object.');
                }

                const resultData: ICalculationResult = apiResult.rawData;

                // ====================================================================
                // <<< CRITICAL FIX: HANDLE THE "NO SOLUTION FOUND" SCENARIO >>>
                // This is a valid outcome, not an error. It means the packing engine
                // could not find a feasible plan for the given items.
                // ====================================================================
                if (!resultData.possible_plans || resultData.possible_plans.length === 0) {
                    reportStep(
                        'no_solution_found',
                        'The packing engine ran successfully but could not find a feasible packing plan.',
                        { unfitted_items: resultData.possible_plans?.[0]?.unfitted_items || 'N/A' }
                    );
                    
                    // Call a dedicated function to generate a user-friendly summary for this case.
                    modelResponseContent = generateNoSolutionSummary(items);
                    
                    // Return successfully without a frontend action.
                    return {
                        modelResponseContent,
                        frontendAction: undefined, // No 3D plan to display
                        thoughts: localThoughts
                    };
                }
                // ====================================================================
                // <<< END OF FIX >>>
                // ====================================================================

                // If we reach this point, it means at least one valid plan was found.
                try {
                    // Generate the summary for the successful packing plan.
                    modelResponseContent = generateLLMSummaryFromCalculation(resultData);

                    console.log(modelResponseContent);

                    const recommended_subscription = resultData.recommended_subscription;
                    const best_plan: IPackingPlan = resultData.possible_plans[0]; // We now know this exists.

                    if (!recommended_subscription) {
                         throw new Error("API response is valid but missing 'recommended_subscription'.");
                    }

                    // Construct the payload for the frontend 3D visualization.
                    const payload: StorageRecommendationPayload = {
                        title: "AI Storage Recommendation",
                        itemCount: items.length,
                        recommendationDetails: {
                            storageType: "Non-Air-Conditioned Locker Storage",
                            optimalSize: recommended_subscription,
                            confidence: "100%"
                        },
                        items: items.map(item => ({ name: item.name })),
                        optimizationTips: ["Please review the detailed 3D plan for placement instructions."],
                        packageOptions: [
                            { type: 'Self Storage', price: '1.336.500 đ/month', isRecommended: recommended_subscription === '2m³' || recommended_subscription === 'Custom' },
                            { type: 'Full Service Storage', price: '835.200 đ/month', isRecommended: false }
                        ],
                        binDimensions: best_plan.bin_dimensions as [number, number, number],
                        placedItems: best_plan.placed_items.map((item: IPlacedItem) => ({
                            name: item.name,
                            position: item.position as [number, number, number],
                            original_dimensions: item.original_dimensions as [number, number, number],
                            dimensions_after_rotation: item.dimensions_after_rotation as [number, number, number],
                            rotation_type: item.rotation_type,
                        })),
                    };

                    frontendAction = {
                        type: 'displayStorageRecommendation',
                        payload: payload
                    };
                    reportStep('action_created', `Frontend action 'displayStorageRecommendation' created successfully.`);

                } catch (e) {
                    const { message } = getErrorMessageAndStack(e);
                    reportStep('action_creation_failed', `Failed to create frontend action or interpret plan.`, { error: message });
                    frontendAction = undefined;
                    modelResponseContent = `An error occurred while processing the packing plan: ${message}.`;
                }
            } else {
                // Handle cases where the API call itself failed (e.g., network error, server down).
                modelResponseContent = apiResult.errorMessage || `Failed to retrieve recommendation.`;
                reportStep('api_call_failed', `API call failed: ${modelResponseContent}`);
            }

            return {
                modelResponseContent,
                frontendAction,
                thoughts: localThoughts
            };
        } catch (error: unknown) {
            // Catch any other unexpected critical errors during the execution.
            const { message: errorMessage, stack: errorStack } = getErrorMessageAndStack(error);
            reportStep('function_error', `Critical error during ${dataType} retrieval: ${errorMessage}`, { error: errorMessage, stack: errorStack });
            return {
                modelResponseContent: `An unexpected critical error occurred. Please check the system logs.`,
                frontendAction: undefined,
                thoughts: localThoughts
            };
        }
    }
}