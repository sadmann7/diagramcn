import { DocsNav } from "@/components/docs/docs-nav";

export default function DocsLayout({ children }: React.PropsWithChildren) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 md:flex-row md:gap-10 md:py-10">
      <aside className="md:sticky md:top-20 md:h-fit md:w-48 md:shrink-0">
        <DocsNav className="flex-row flex-wrap gap-x-6 gap-y-3 md:flex-col md:gap-6" />
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
