export default function TopicLoading() {
  return (
    <div className="min-h-screen flex flex-col bg-bg text-text animate-pulse">
      <div className="h-16 border-b border-border bg-surface" />
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-10 md:py-14">
        <div className="h-4 w-32 bg-surface rounded mb-6" />
        <div className="border-b border-border pb-8 mb-8 flex justify-between items-end">
          <div className="space-y-3">
            <div className="h-4 w-48 bg-surface rounded" />
            <div className="h-10 w-72 bg-surface rounded" />
            <div className="h-5 w-96 bg-surface rounded" />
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
