import type { ApiRequest, ApiResponse } from "./_lib/http.js";
import { handleBookingsRequest } from "./_lib/bookingsController.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  return handleBookingsRequest(req, res);
}
