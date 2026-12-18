import { apiSuccess } from "@/server/api/response";
import { getAllTopics } from "@/server/curriculum/catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  const topics = getAllTopics();
  return apiSuccess(topics);
}
