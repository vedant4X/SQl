import { apiSuccess } from "@/server/api/response";
import { getAllTopics } from "@/server/curriculum/catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  const topics = getAllTopics();
  return apiSuccess(topics, 200, {
    "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
  });
}
