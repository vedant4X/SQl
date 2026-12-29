import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";

export default function InterviewLoading() {
  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />
      <main id="main-content" className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-10">
        <h1 className="text-3xl font-bold">SQL Interview Practice</h1>
        <p role="status" className="mt-4 text-text-muted">Loading interview questions…</p>
      </main>
      <Footer />
    </div>
  );
}
