"use client";

import { useState } from "react";
import {
  ArrowRightIcon,
  ShareIcon,
  SquarePlusIcon,
  SmartphoneIcon,
} from "lucide-react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { promptInstall, useInstallState } from "@/lib/install-prompt";
import { cn } from "@/lib/utils";

// iPhone/iPad only: Safari has no install dialog, so we show the steps.
const IOS_STEPS = [
  { icon: ShareIcon, text: "Tap the Share button at the bottom of Safari." },
  { icon: SquarePlusIcon, text: "Scroll down and tap “Add to Home Screen”." },
  { icon: SmartphoneIcon, text: "Tap “Add”. The Sharif Store icon appears on your home screen." },
];

/**
 * "Install app" button. On Android/desktop it appears only when the browser
 * can install in one tap, and opens the install dialog directly. On iPhone it
 * shows the Add to Home Screen steps. Hidden once the app is installed.
 */
export function InstallAppButton({
  variant,
  onDone,
}: {
  variant: "menu" | "footer";
  /** Called before the install dialog opens, e.g. to close the menu. */
  onDone?: () => void;
}) {
  const state = useInstallState();
  const [guideOpen, setGuideOpen] = useState(false);

  if (state === "installed" || state === "none") return null;

  const install = async () => {
    if (state === "prompt") {
      onDone?.();
      await promptInstall();
    } else {
      setGuideOpen(true);
    }
  };

  const steps = IOS_STEPS;

  return (
    <>
      {variant === "menu" ? (
        <button
          type="button"
          onClick={() => void install()}
          className="group flex w-full items-center justify-between rounded-xl bg-primary/8 px-4 py-4 text-left font-heading text-lg font-semibold text-primary transition-colors hover:bg-primary/12"
        >
          <span className="flex items-center gap-2.5">
            <SmartphoneIcon aria-hidden="true" className="size-5" />
            Install our app
          </span>
          <ArrowRightIcon aria-hidden="true" className="size-4" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void install()}
          className={cn(
            "inline-flex items-center gap-1.5 text-left text-background/65 transition-colors hover:text-background",
          )}
        >
          <SmartphoneIcon aria-hidden="true" className="size-4" />
          Install our app
        </button>
      )}

      <Sheet open={guideOpen} onOpenChange={setGuideOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl px-5 pt-2 pb-8">
          <SheetHeader className="px-0">
            <SheetTitle className="font-heading text-xl font-semibold">
              Install The Sharif Store
            </SheetTitle>
            <SheetDescription>
              Shop faster from your home screen, full screen, like any other app.
            </SheetDescription>
          </SheetHeader>
          <ol className="flex flex-col gap-4">
            {steps.map((step, index) => {
              const Icon = step.icon;
              return (
                <li key={step.text} className="flex items-start gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                    {index + 1}
                  </span>
                  <span className="flex items-center gap-2 pt-1 text-sm leading-5">
                    <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                    {step.text}
                  </span>
                </li>
              );
            })}
          </ol>
        </SheetContent>
      </Sheet>
    </>
  );
}
