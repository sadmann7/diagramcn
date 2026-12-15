import { cn } from "@/lib/utils";

interface DocsPageHeaderProps extends React.ComponentProps<"header"> {
  title: string;
  description: string;
}

export function DocsPageHeader({
  title,
  description,
  className,
  children,
  ...props
}: DocsPageHeaderProps) {
  return (
    <header className={cn("flex flex-col gap-2", className)} {...props}>
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="text-base text-pretty text-muted-foreground">
        {description}
      </p>
      {children}
    </header>
  );
}

interface DocsSectionProps extends React.ComponentProps<"section"> {
  id: string;
  title: string;
  level?: 2 | 3;
}

export function DocsSection({
  id,
  title,
  level = 2,
  className,
  children,
  ...props
}: DocsSectionProps) {
  const Heading = level === 2 ? "h2" : "h3";

  return (
    <section
      aria-labelledby={id}
      className={cn("flex flex-col gap-4", className)}
      {...props}
    >
      <Heading
        id={id}
        className={cn(
          "scroll-mt-20 font-semibold tracking-tight",
          level === 2 ? "border-b pb-2 text-xl" : "text-lg",
        )}
      >
        {title}
      </Heading>
      {children}
    </section>
  );
}

export function DocsProse({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 text-sm leading-6 text-foreground/90 [&_a]:font-medium [&_a]:underline [&_a]:underline-offset-4 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.8125rem]",
        className,
      )}
      {...props}
    />
  );
}
