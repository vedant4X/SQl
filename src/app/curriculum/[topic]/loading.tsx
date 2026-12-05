export default function TopicLoading() {
  return (
    <div role="status" aria-label="Loading topic questions" className="min-h-screen flex flex-col bg-bg text-text animate-pulse">
      <span className="sr-only">Loading topic questions...</span>
      <div className="h-16 border-b border-border bg-surface" />
      <main id="main-content" className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-10 md:py-14">
        <div className="h-4 w-32 bg-surface rounded mb-6" />
        <div className="border-b border-border pb-8 mb-8 flex flex-wrap justify-between items-end gap-4">
          <div className="space-y-3 w-full max-w-sm">
            <div className="h-4 w-48 bg-surface rounded" />
            <div className="h-10 w-full max-w-xs bg-surface rounded" />
            <div className="h-5 w-full max-w-sm bg-surface rounded" />
          </div>
          <div className="h-16 w-32 bg-surface rounded" />
        </div>

        <div className="space-y-3">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className="h-16 bg-surface rounded-card border border-border" />
          ))}
        </div>
      </main>
    </div>
  );
}
