import type { Component } from "vue";
import { icons, Puzzle } from "@lucide/vue";

const iconRegistry = icons as Record<string, Component>;

function toPascalCase(name: string): string {
  return name
    .split("-")
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join("");
}

/** Resolves a Lucide icon name (kebab-case or PascalCase) to a component. */
export function resolvePluginIcon(key?: string): Component {
  if (!key) return Puzzle;
  if (Object.hasOwn(iconRegistry, key)) return iconRegistry[key]!;
  const pascal = toPascalCase(key);
  if (Object.hasOwn(iconRegistry, pascal)) return iconRegistry[pascal]!;
  return Puzzle;
}
