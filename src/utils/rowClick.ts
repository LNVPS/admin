import type React from "react";

export function isInteractiveTarget(event: React.MouseEvent): boolean {
  const target = event.target as HTMLElement | null;
  return !!target?.closest("a, button, input, select, textarea, label");
}

export function rowClickHandler(onActivate: () => void) {
  return (event: React.MouseEvent) => {
    if (!isInteractiveTarget(event)) {
      onActivate();
    }
  };
}
