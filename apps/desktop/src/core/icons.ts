import type { Component } from "vue";
import { Boxes, Container, Terminal, GitBranch, Network, Play, Puzzle } from "@lucide/vue";

const iconMap: Record<string, Component> = {
  boxes: Boxes,
  container: Container,
  terminal: Terminal,
  "git-branch": GitBranch,
  network: Network,
  play: Play,
  puzzle: Puzzle,
};

/** Resolves a plugin manifest icon key to a shell icon component. */
export function resolvePluginIcon(key?: string): Component {
  return (key && iconMap[key]) || Puzzle;
}
