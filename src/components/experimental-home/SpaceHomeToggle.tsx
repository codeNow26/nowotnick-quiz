import { ArrowLeft, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export function SpaceHomeToggle({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  const label = active ? "Zur klassischen Startseite" : "Experimentelles Design";
  return (
    <div className="relative inline-flex">
      <TooltipProvider delayDuration={260}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={label}
              onClick={onToggle}
            >
              {active ? <ArrowLeft aria-hidden="true" /> : <Rocket aria-hidden="true" />}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="motion-reduce:animate-none">
            {label}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  );
}
