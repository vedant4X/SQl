import { apiSuccess } from "@/server/api/response";
import { getDatasetsCatalog } from "@/server/datasets/catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  const datasets = getDatasetsCatalog();
  return apiSuccess(datasets, 200, {
    "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
  });
}
