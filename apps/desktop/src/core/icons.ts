import type { Component } from "vue";
import { Boxes, Terminal, GitBranch, Puzzle } from "@lucide/vue";

const iconMap: Record<string, Component> = {
  boxes: Boxes,
  terminal: Terminal,
  "git-branch": GitBranch,
  puzzle: Puzzle,
};

/** Resolves a plugin manifest icon key to a shell icon component. */
export function resolvePluginIcon(key?: string): Component {
  return (key && iconMap[key]) || Puzzle;
}
