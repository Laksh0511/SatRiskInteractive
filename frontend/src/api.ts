import axios from "axios";
import type {
  CalculationRequest,
  CalculationResponse,
  CelesTrakQuery,
  SatelliteSearchResponse
} from "./types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "/api";

function toApiError(caught: unknown, fallback: string): Error {
  if (axios.isAxiosError(caught) && caught.response?.data && typeof caught.response.data === "object") {
    const message = (caught.response.data as { message?: string }).message;
    return new Error(message ?? fallback);
  }
  return caught instanceof Error ? caught : new Error(fallback);
}

export async function calculateRisk(payload: CalculationRequest): Promise<CalculationResponse> {
  try {
    const response = await axios.post<CalculationResponse>(`${API_BASE_URL}/calculate`, payload);
    return response.data;
  } catch (caught) {
    throw toApiError(caught, "Calculation failed.");
  }
}

export async function searchSatellites(
  query: CelesTrakQuery,
  options?: { limit?: number; signal?: AbortSignal }
): Promise<SatelliteSearchResponse> {
  try {
    const response = await axios.get<SatelliteSearchResponse>(`${API_BASE_URL}/satellites`, {
      params: {
        type: query.type,
        value: query.value,
        limit: options?.limit ?? 12
      },
      signal: options?.signal,
      timeout: 8500
    });
    return response.data;
  } catch (caught) {
    if (axios.isCancel(caught)) {
      throw caught;
    }
    throw toApiError(caught, "Satellite search failed.");
  }
}

export async function checkHealth(): Promise<boolean> {
  try {
    const response = await axios.get(`${API_BASE_URL}/health`, { timeout: 3000 });
    return response.status === 200;
  } catch {
    return false;
  }
}
