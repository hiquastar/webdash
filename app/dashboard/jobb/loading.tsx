// @map Shown at once while the Jobb page loads a new month: grey shapes where the content will be.

export default function Loading() {
  const block = "animate-pulse rounded-2xl bg-raised";
  return (
    <div className="flex flex-col" aria-busy="true" aria-label="Laddar jobb">
      {/* The real header's shape (title, search, Ny bokning) in the same place, so switching to Jobb
          does not make the title or the search jump while the page loads. */}
      <div className="flex items-center gap-3 px-4 pt-6 pb-1 md:px-10 md:pt-9">
        <h1 className="text-[34px] leading-none font-normal tracking-tight md:text-[40px]">Jobb</h1>
        <div className="ml-auto size-11 rounded-[12px] border border-dashed border-edge-strong" />
        <div className="hidden h-11 w-40 rounded-[14px] border border-dashed border-edge-strong md:block" />
      </div>
      <div className="flex flex-col gap-5 px-4 py-5 md:px-10 lg:flex-row">
        <div className="flex flex-col gap-3.5 lg:w-[340px]">
          <div className={`${block} h-[380px]`} />
          <div className={`${block} h-[140px]`} />
        </div>
        <div className="flex flex-1 flex-col gap-3.5">
          <div className={`${block} h-9 w-72`} />
          <div className={`${block} h-[260px]`} />
          <div className={`${block} h-[200px]`} />
        </div>
      </div>
    </div>
  );
}
