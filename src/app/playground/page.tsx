import type { Metadata } from "next";
import { Terminal, Play, RotateCcw } from "lucide-react";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";

export const metadata: Metadata = {
  title: `Freeform Playground - ${BRAND_NAME}`,
  description: "Interactive MySQL 8.4 sandbox playground for freeform schema creation and querying.",
};

export default function PlaygroundPage() {
  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />

      <main id="main-content" className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-8 flex flex-col">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-border gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-accent mb-1">
              <Terminal className="w-4 h-4" aria-hidden="true" />
              <span>ISOLATED SANDBOX</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text">
              Freeform SQL Playground
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              className="px-4 py-2 rounded-full border border-border hover:border-accent text-text text-sm font-medium inline-flex items-center gap-2 focus-ring"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset Schema
            </button>
            <button
              type="button"
              className="btn-sweep px-5 py-2 rounded-full bg-accent text-on-accent text-sm font-semibold inline-flex items-center gap-2 focus-ring shadow-sm"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              Run Query
            </button>
          </div>
        </div>

        {/* Workspace Container */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-6 min-h-[450px]">
          <div className="rounded-card bg-surface border border-border p-4 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-border text-xs font-mono text-text-muted">
              <span>SQL EDITOR</span>
              <span>MySQL 8.4</span>
            </div>
            <div className="flex-1 pt-4 font-mono text-sm text-text-muted flex flex-col justify-between">
              <pre className="text-text leading-relaxed">
{`-- Create tables and run experimental queries
CREATE TABLE notes (
  id INT PRIMARY KEY AUTO_INCREMENT,
  content VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO notes (content) VALUES ('Welcome to Quro Playground!');
SELECT * FROM notes;`}
              </pre>
              <div className="text-xs text-text-muted pt-4 border-t border-border">
                Statements are executed sequentially inside your private sandbox schema.
              </div>
            </div>
          </div>

          <div className="rounded-card bg-surface border border-border p-4 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-border text-xs font-mono text-text-muted">
              <span>OUTPUT & RESULTS</span>
              <span>0 rows</span>
            </div>
            <div className="flex-1 flex items-center justify-center text-center p-8 text-text-muted text-sm font-mono">
              Ready to execute. Write SQL on the left and click Run Query.
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
