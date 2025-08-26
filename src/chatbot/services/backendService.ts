// src/chatbot/services/backendService.ts
import { getErrorMessageAndStack } from '../../utils/errorUtils';
import { ApiCallResult } from '../shared/types';

const PYTHON_API_BASE_URL = 'http://127.0.0.1:8000';

// Hàm này bây giờ trả về ApiCallResult<any> vì nó không biết kiểu dữ liệu cụ thể
export async function executePostApiCall(endpoint: string, payload: object): Promise<ApiCallResult<any>> {
    const fullUrl = `${PYTHON_API_BASE_URL}${endpoint}`;
    console.log("Payload send to Python Server:\n", payload);
    try {
        const response = await fetch(fullUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify(payload)
        });

        const rawResponseText = await response.text();

        if (!response.ok) {
            const errorMessage = `API Error (${response.status}): ${rawResponseText}`;
            // rawData ở đây là string, hoàn toàn hợp lệ với định nghĩa mới
            return { success: false, rawData: rawResponseText, errorMessage };
        }

        const parsedData = JSON.parse(rawResponseText);
        // rawData ở đây là object (any), cũng hợp lệ với định nghĩa mới
        return { success: true, rawData: parsedData };
    } catch (error: unknown) {
        const { message: errorMessage } = getErrorMessageAndStack(error);
        return { success: false, rawData: null, errorMessage: `Network/Process Error: ${errorMessage}` };
    }
}