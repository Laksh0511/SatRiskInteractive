import axios from "axios";
import type { CalculationRequest, CalculationResponse } from "./types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

export async function calculateRisk(payload: CalculationRequest): Promise<CalculationResponse> {
  try {
    const response = await axios.post<CalculationResponse>(`${API_BASE_URL}/calculate`, payload);
    return response.data;
  } catch (caught) {
    if (axios.isAxiosError(caught) && caught.response?.data && typeof caught.response.data === "object") {
      const message = (caught.response.data as { message?: string }).message;
      throw new Error(message ?? "Calculation failed.");
    }
    throw caught;
  }
}

export async function checkHealth(): Promise<boolean> {
  try {
    const response = await axios.get(`${API_BASE_URL}/health`, { timeout: 1500 });
    return response.status === 200;
  } catch {
    return false;
  }
}
