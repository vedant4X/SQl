import Link from "next/link";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />

      <main id="main-content" className="relative flex-1 flex flex-col items-center justify-center p-6 text-center overflow-hidden">
        {/* Sun blob at 15% to 20% opacity (14.2) */}
        <div
          aria-hidden="true"
          className="absolute w-[500px] h-[500px] rounded-full pointer-events-none opacity-20 -z-10"
          style={{
            background:
              "radial-gradient(circle, rgb(var(--color-sun-rgb)) 0%, transparent 70%)",
          }}
        />

        <div className="max-w-md mx-auto z-10">
          <span className="text-xs font-mono uppercase tracking-widest text-accent-ink mb-2 block">
            ERROR 404
          </span>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-text mb-4">
            Page Not Found
          </h1>
          <p className="text-base text-text-muted mb-8 leading-relaxed">
            The database route or curriculum question you are searching for does not exist in {BRAND_NAME}.
          </p>
          <Link
            href="/"
            className="btn-sweep px-8 py-3 rounded-full bg-accent text-on-accent font-medium text-sm inline-flex items-center justify-center focus-ring shadow-md"
          >
            Return to Overview
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}
