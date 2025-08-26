// src/chatbot/services/getRecommendation.service.ts
import { executePostApiCall } from './backendService';
import { ApiCallResult, Item, OptimizationWeights  } from '../shared/types';
import { ICalculationResult } from '../models/storageRequest.model';

// <<< THAY ĐỔI: Hàm này bây giờ trả về một kiểu cụ thể hơn >>>
export async function executeGetStorageRecommendation(
    items: Item[],
    optimizationWeights?: OptimizationWeights 
): Promise<ApiCallResult<ICalculationResult>> {
    try {
         const payload = { 
            items,
            optimizationWeights
        };
        
        return await executePostApiCall('/api/recommendation', payload);
    } catch (error) {
        return { success: false, rawData: null, errorMessage: 'Critical error in service wrapper.' };
    }
}