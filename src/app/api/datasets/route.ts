import { apiSuccess } from "@/server/api/response";
import { getDatasetsCatalog } from "@/server/datasets/catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  const datasets = getDatasetsCatalog();
  return apiSuccess(datasets);
}
