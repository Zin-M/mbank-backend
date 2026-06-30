import type { ApiResponse, PaginatedResponse } from "../types/index.js";

/**
 * Build a successful API response.
 */
export function successResponse<T>(data: T, message?: string): ApiResponse<T> {
  return {
    success: true,
    data,
    ...(message && { message }),
  };
}

/**
 * Build an error API response.
 */
export function errorResponse(error: string, message?: string): ApiResponse<never> {
  return {
    success: false,
    error,
    ...(message && { message }),
  };
}

/**
 * Build a paginated API response with metadata.
 */
export function paginatedResponse<T>(
  data: T[],
  total: number,
  page: number,
  limit: number,
): PaginatedResponse<T> {
  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}
