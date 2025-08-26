import { ICalculationResult, IPlacedItem } from '../models/storageRequest.model';
import { Item } from '../shared/types';

/**
 * Helper function to describe an item's relative vertical position (e.g., "on the floor", "on top of the Sofa").
 * It checks for items directly underneath with a physical overlap.
 * @param item - The item whose position is being described.
 * @param allItems - The list of all placed items to check against for support.
 * @returns A human-readable string describing the item's support.
 */
function getRelativePosition(item: IPlacedItem, allItems: IPlacedItem[]): string {
    // An item is considered on the floor if its Z position is effectively zero.
    if (item.position[2] < 1) {
        return 'on the floor';
    }

    // Find items that are directly beneath the current item.
    const supportingItems = allItems.filter(other =>
        // Condition 1: The vertical distance is negligible (they are stacked).
        // Checks if the bottom of 'item' is at the same height as the top of 'other'.
        Math.abs(item.position[2] - (other.position[2] + other.dimensions_after_rotation[2])) < 1 &&

        // Condition 2: There is an overlap on the X-Y plane (they are physically touching).
        item.position[0] < (other.position[0] + other.dimensions_after_rotation[0]) &&
        (item.position[0] + item.dimensions_after_rotation[0]) > other.position[0] &&
        item.position[1] < (other.position[1] + other.dimensions_after_rotation[1]) &&
        (item.position[1] + item.dimensions_after_rotation[1]) > other.position[1]
    );

    if (supportingItems.length > 0) {
        // Get the unique names of the supporting items to avoid repetition (e.g., "on top of box_1 and box_1").
        const supporterNames = [...new Set(supportingItems.map(i => i.name))];
        return `on top of the ${supporterNames.join(' and ')}`;
    }

    // Fallback for items not on the floor but with no clear supporter (this should be rare in valid plans).
    return `at a height of ${item.position[2]}mm`;
}

/**
 * Generates a comprehensive, human-readable summary from the backend's calculation result.
 * This report is designed for the LLM to use as its primary source of information,
 * enabling it to provide a helpful and conversational response to the user.
 * @param result - The entire result object from the Python API.
 * @returns A detailed string describing the recommendation and a step-by-step packing plan.
 */
export function generateLLMSummaryFromCalculation(result: ICalculationResult): string {
    // This check serves as a robust fallback, though this case should be handled earlier in the handler.
    if (!result || !result.possible_plans || result.possible_plans.length === 0) {
        return "The packing calculation was unsuccessful, and no valid plan could be found. This might be because one or more items are too large to fit in any available storage option.";
    }

    const { recommended_subscription, custom_dimensions } = result;
    const best_plan = result.possible_plans[0];
    const { placed_items, volume_utilization } = best_plan;
    const finalDimensions = custom_dimensions || best_plan.bin_dimensions;

    // --- Part 1: The Top-Level Recommendation ---
    let summary = `We recommend a **${recommended_subscription}** storage unit for your items. `;
    if (recommended_subscription === 'Custom') {
        summary += `The final dimensions will be **${finalDimensions[0]}mm** (Width) x **${finalDimensions[1]}mm** (Depth) x **${finalDimensions[2]}mm** (Height). `;
    }
    summary += `This plan uses approximately **${(volume_utilization * 100).toFixed(1)}%** of the unit's space, providing a good balance between storage and accessibility!\n\n`;
    
    // --- Part 2: The Step-by-Step Packing Plan ---
    summary += `To help you get started with packing your unit, here's a suggested plan:\n\n`;

    // Sort items to create a logical packing order that a human would follow:
    // 1. By Z-coordinate (bottom-up): Place all floor items first, then the next layer, etc.
    // 2. By Y-coordinate (back-to-front): For items on the same layer, place items at the back first.
    const sortedItems = [...placed_items].sort((a, b) => {
        if (a.position[2] !== b.position[2]) return a.position[2] - b.position[2];
        return a.position[1] - b.position[1];
    });

    const packingSteps: string[] = [];
    sortedItems.forEach((item, index) => {
        const relativePos = getRelativePosition(item, placed_items);
        const positionDescription = `at (${item.position[0]}mm width, ${item.position[1]}mm depth)`;
        
        // Use conversational prefixes for the steps.
        let stepPrefix: string;
        if (index === 0) {
            stepPrefix = "Start with the";
        } else if (index === sortedItems.length - 1) {
            stepPrefix = "Finally, place the";
        } else {
            stepPrefix = "Next, place the";
        }
        
        packingSteps.push(`- **${stepPrefix} ${item.name}:** Position this item ${relativePos}, located ${positionDescription}.`);
    });

    summary += packingSteps.join('\n');
    
    // // --- Part 3: General Advice ---
    // summary += "\n\n**Pro Storage Tips:**\n- Remember to wrap fragile items like TVs and mirrors in protective blankets or bubble wrap before placing them in the unit.\n- For tall or unstable items, we recommend using bungee cords or straps to secure them to the wall or other sturdy items for extra safety.";

    return summary;
}

/**
 * Generates a user-friendly summary for the LLM when no feasible packing solution is found.
 * @param items - The original list of items the user provided, used to give more specific advice.
 * @returns A string explaining the situation and offering helpful next steps.
 */
export function generateNoSolutionSummary(items: Item[]): string {
    // Try to identify the largest item by volume, as it's often the cause of the failure.
    let largestItem: Item | null = null;
    if (items && items.length > 0) {
        largestItem = items.reduce((prev, current) => {
            const prevVolume = prev.width * prev.height * prev.depth;
            const currentVolume = current.width * current.height * current.depth;
            return (prevVolume > currentVolume) ? prev : current;
        });
    }

    let message = "Unfortunately, after analyzing your items, I couldn't find a suitable storage solution.";
    message += " This typically happens if one or more items are too large for our standard or even custom storage options.";

    if (largestItem) {
        message += ` The item '${largestItem.name}' seems to be particularly large.`;
        message += " You might want to consider disassembling it, if possible, or seeking a specialized storage solution for oversized items.";
    }
    
    message += "\n\nCould you please double-check the dimensions of your items, or would you like to try removing an item and running the calculation again?";

    return message;
}