import { Button } from "@diagramcn/ui/components/button";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center gap-6 px-4 pt-32 sm:pt-40">
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="max-w-md text-center text-sm text-balance text-muted-foreground">
        Nothing is saved at this address. Check the link, or start a new canvas.
      </p>
      <Button
        variant="outline"
        nativeButton={false}
        render={<Link href="/canvas" />}
      >
        Open the canvas
      </Button>
    </div>
  );
}
