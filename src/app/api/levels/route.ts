import { apiSuccess } from "@/server/api/response";
import { getCurriculumLevels } from "@/server/curriculum/catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  const levels = getCurriculumLevels();
  return apiSuccess(levels);
}
