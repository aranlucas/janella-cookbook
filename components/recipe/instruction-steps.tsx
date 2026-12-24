import { Timer } from "lucide-react";
import { groupInstructions } from "@/lib/recipe-groups";
import { cn } from "@/lib/utils";
import type { Instruction } from "@/types/recipe";

interface InstructionStepsProps {
  readonly instructions: readonly Instruction[];
  readonly className?: string;
}

export function InstructionSteps({ instructions, className }: InstructionStepsProps) {
  const groups = groupInstructions(instructions);

  return (
    <div className={cn("flex flex-col gap-8", className)}>
      {groups.map(({ name, items }) => (
        <div key={name || "ungrouped"}>
          {name && (
            <h3 className="mbe-4 font-display text-2xl font-semibold text-foreground">{name}</h3>
          )}
          <ol className="flex flex-col gap-5">
            {items.map((instruction, index) => (
              <li key={instruction.id} className="flex gap-x-4">
                <span
                  aria-hidden="true"
                  className="w-10 shrink-0 font-display text-3xl leading-none font-semibold text-primary tabular-nums sm:w-14 sm:text-4xl"
                >
                  {index + 1}
                </span>
                <div className="flex max-w-prose min-w-0 flex-col gap-1.5 pbs-0.5">
                  <p className="text-base leading-relaxed wrap-anywhere text-foreground sm:text-lg">
                    {instruction.text}
                  </p>
                  {instruction.duration && (
                    <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Timer className="size-3.5" aria-hidden="true" />
                      About {instruction.duration} min
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}
