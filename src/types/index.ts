/**
 * Standard API response envelope used by all endpoints.
 */
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

/**
 * Query parameters for paginated list endpoints.
 */
export interface PaginationParams {
  page: number;
  limit: number;
}

/**
 * Response shape for paginated list endpoints.
 */
export interface PaginatedResponse<T = unknown> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
