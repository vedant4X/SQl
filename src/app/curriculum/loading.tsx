export default function CurriculumLoading() {
  return (
    <div role="status" aria-label="Loading curriculum" className="min-h-screen flex flex-col bg-bg text-text animate-pulse">
      <span className="sr-only">Loading curriculum...</span>
      <div className="h-16 border-b border-border bg-surface" />
      <main id="main-content" className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-12 md:py-16">
        <div className="h-6 w-32 bg-surface rounded mb-4" />
        <div className="h-12 w-full max-w-xs bg-surface rounded mb-4" />
        <div className="h-5 w-full max-w-sm bg-surface rounded mb-12" />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 bg-surface rounded-card border border-border" />
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-48 bg-surface rounded-card border border-border" />
          ))}
        </div>
      </main>
    </div>
  );
}
