export default function GlobalLoading() {
  return (
    <div className="min-h-screen bg-canvas p-6 lg:pl-72">
      <div className="mx-auto max-w-[1200px] animate-pulse space-y-6">
        <div className="h-36 rounded-3xl bg-white/80 shadow-sm" />
        <div className="grid gap-6 md:grid-cols-3">
          <div className="h-44 rounded-2xl bg-white/80 shadow-sm" />
          <div className="h-44 rounded-2xl bg-white/80 shadow-sm" />
          <div className="h-44 rounded-2xl bg-white/80 shadow-sm" />
        </div>
        <div className="h-80 rounded-3xl bg-white/80 shadow-sm" />
      </div>
    </div>
  );
}
