// src/chatbot/tools/functionDeclarations.ts

import { FunctionDeclaration, Type } from "@google/genai";

// =================================================================
// CÔNG CỤ DÀNH CHO HOST AGENT
// =================================================================

/**
 * Công cụ để ủy quyền nhiệm vụ cho một agent chuyên gia sau khi
 * Host Agent đã hoàn thành giai đoạn thu thập và làm giàu dữ liệu.
 */
export const enRouteToAgentDeclaration: FunctionDeclaration = {
    name: "routeToAgent",
    description: "Routes a specific task to a designated specialist agent (e.g., StorageAgent) after all prerequisite data has been collected and prepared.",
    parameters: {
        type: Type.OBJECT,
        properties: {
            targetAgent: {
                type: Type.STRING,
                description: "The identifier of the specialist agent. Must be 'StorageAgent' for storage analysis tasks.",
            },
            taskDescription: {
                type: Type.STRING,
                description: "A JSON string representing the task details. For 'StorageAgent', this must be a JSON object with an 'items' array, where items have been enriched with physical properties.",
            }
        },
        required: ["targetAgent", "taskDescription"],
    },
};

/**
 * CÔNG CỤ MỚI: Dùng để làm giàu dữ liệu vật phẩm với các thuộc tính vật lý.
 * Đây là bước bắt buộc trước khi gọi routeToAgent.
 */
export const enEnrichItemPropertiesDeclaration: FunctionDeclaration = {
    name: "enrich_item_properties",
    description: "Takes a list of item objects (with names and dimensions) and returns the same list enriched with estimated physical properties like weight and stackability (max_weight_on_top).",
    parameters: {
        type: Type.OBJECT,
        properties: {
            items: {
                type: Type.ARRAY,
                description: "An array of item objects, where each object includes at least a name, width, height, and depth.",
                items: {
                    type: Type.OBJECT,
                    properties: {
                        name: { type: Type.STRING },
                        width: { type: Type.NUMBER },
                        height: { type: Type.NUMBER },
                        depth: { type: Type.NUMBER },
                    },
                    required: ["name", "width", "height", "depth"],
                }
            }
        },
        required: ["items"],
    },
};

/**
 * CÔNG CỤ MỚI: Dùng để tạo báo cáo thân thiện cho người dùng từ dữ liệu kỹ thuật.
 * Đây là bước cuối cùng trong quy trình của Host Agent.
 */
export const enGenerateReportDeclaration: FunctionDeclaration = {
    name: "generate_report",
    description: "Takes a raw JSON object containing the storage analysis and transforms it into a polished, user-friendly summary in Markdown format.",
    parameters: {
        type: Type.OBJECT,
        properties: {
            analysisData: {
                type: Type.OBJECT,
                description: "The complete JSON object returned by the StorageAgent, containing the recommendation and packing plans.",
            }
        },
        required: ["analysisData"],
    },
};


// =================================================================
// CÔNG CỤ DÀNH CHO STORAGE AGENT
// =================================================================

/**
 * Công cụ duy nhất của Storage Agent, dùng để gọi đến backend Python
 * để thực hiện tính toán sắp xếp.
 */
export const enGetStorageRecommendationDeclaration: FunctionDeclaration = {
    name: "get_storage_recommendation",
    description: "Calculates the optimal storage size and packing plan for a given list of items by calling a specialized backend service.",
    parameters: {
        type: Type.OBJECT,
        properties: {
            items: {
                type: Type.ARRAY,
                description: "An array of objects, where each object represents an item to be stored and includes its name, width, height, depth, and physical properties.",
                items: {
                    type: Type.OBJECT,
                    properties: {
                        name: { type: Type.STRING },
                        width: { type: Type.NUMBER },
                        height: { type: Type.NUMBER },
                        depth: { type: Type.NUMBER },
                        weight: { type: Type.NUMBER },
                        max_weight_on_top: { type: Type.NUMBER },
                        accessibility_priority: {
                            type: Type.NUMBER,
                            description: "Priority for accessibility (1=low, 10=high). Higher values mean the item should be placed closer to the front."
                        },
                    },
                    required: ["name", "width", "height", "depth"],
                }
            }
        },
        required: ["items"]
    }
};