import type { Unsubscribe } from "@djoot-dev/all-the-things-sdk";

export interface RegisteredCommand {
  id: string;
  pluginId: string;
  title: string;
  shortcut?: string;
  handler: () => void | Promise<void>;
}

export class CommandRegistry {
  private commands = new Map<string, RegisteredCommand>();

  register(entry: RegisteredCommand): Unsubscribe {
    this.commands.set(entry.id, entry);
    return () => {
      if (this.commands.get(entry.id) === entry) {
        this.commands.delete(entry.id);
      }
    };
  }

  list(): RegisteredCommand[] {
    return Array.from(this.commands.values());
  }

  async execute(id: string): Promise<void> {
    const cmd = this.commands.get(id);
    if (!cmd) return;
    await cmd.handler();
  }
}
