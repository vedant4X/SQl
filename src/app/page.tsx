import { BRAND_NAME } from "@/config/brand";

export default function HomePage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-8 text-center">
      <h1 className="text-4xl md:text-6xl font-semibold tracking-tight text-cloud mb-4">
        {BRAND_NAME}
      </h1>
      <p className="text-lg text-cloud/70 max-w-xl">
        Practice SQL Until It Clicks. Real MySQL 8 practice against real datasets.
      </p>
    </main>
  );
}
