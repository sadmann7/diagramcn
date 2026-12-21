"use client";

import { ArrowRight, Loader } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRegistry } from "@/hooks/use-registry";
import { parseRegistryCommand } from "@/lib/command";
import { cn } from "@/lib/utils";

interface RegistryInputProps extends React.ComponentProps<"div"> {}

export function RegistryInput({ className, ...props }: RegistryInputProps) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const { onRegistryUrlChange } = useRegistry();
  const [input, setInput] = React.useState("");
  const [isInvalid, setIsInvalid] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const onInputChange = React.useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setInput(event.target.value);
      setIsInvalid(false);
    },
    [],
  );

  const onSubmit = React.useCallback(() => {
    const url = parseRegistryCommand(input);
    if (!url) {
      setIsInvalid(true);
      inputRef.current?.focus();
      return;
    }

    startTransition(() => {
      onRegistryUrlChange(url);
      router.push("/registry");
    });
  }, [input, router, onRegistryUrlChange]);

  const onInputKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        onSubmit();
      }
    },
    [onSubmit],
  );

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.key === "/" &&
        event.target instanceof HTMLElement &&
        !event.target.matches("input, textarea, [contenteditable]")
      ) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className={cn("relative h-12 w-full max-w-2xl", className)} {...props}>
      <Input
        ref={inputRef}
        aria-invalid={isInvalid}
        aria-describedby={isInvalid ? "registry-error" : undefined}
        placeholder="Type registry here..."
        className="h-full pr-10"
        value={input}
        onChange={onInputChange}
        onKeyDown={onInputKeyDown}
        autoFocus
      />
      <Button
        aria-label="Visualize registry"
        variant="ghost"
        size="icon"
        className="absolute top-0 right-0 h-full rounded-l-none text-muted-foreground hover:text-foreground hover:dark:bg-transparent"
        onClick={onSubmit}
        disabled={isPending}
      >
        {isPending ? <Loader className="animate-spin" /> : <ArrowRight />}
      </Button>
      <p
        id="registry-error"
        role="alert"
        className="mt-2 px-2 text-sm text-destructive sm:px-0"
      >
        {isInvalid &&
          "Enter a name like button, a command like npx shadcn add button, or an HTTPS registry URL."}
      </p>
    </div>
  );
}
