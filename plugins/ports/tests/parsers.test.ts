import { describe, expect, test } from "bun:test";
import {
  parseLsofOutput,
  parseSsOutput,
  parseTasklistCsv,
  parseWindowsNetstat,
} from "../src/parsers";

describe("parseLsofOutput", () => {
  test("parses macOS/Linux lsof listening sockets, dedupes, and sorts by port", () => {
    const raw = [
      "COMMAND     PID   USER   FD   TYPE             DEVICE SIZE/OFF NODE NAME",
      "node      12345 daniel   23u  IPv6 0x1234567890      0t0  TCP [::1]:5173 (LISTEN)",
      "My\\x20App  999 daniel   10u  IPv4 0x9999999999      0t0  TCP 127.0.0.1:3000 (LISTEN)",
      "My\\x20App  999 daniel   11u  IPv4 0x9999999999      0t0  TCP 127.0.0.1:3000 (LISTEN)",
    ].join("\n");

    expect(parseLsofOutput(raw)).toEqual([
      { port: 3000, address: "127.0.0.1", pid: 999, processName: "My App", protocol: "tcp" },
      { port: 5173, address: "::1", pid: 12345, processName: "node", protocol: "tcp" },
    ]);
  });
});

describe("parseSsOutput", () => {
  test("parses Linux ss output with process metadata", () => {
    const raw = [
      "State   Recv-Q Send-Q Local Address:Port Peer Address:Port Process",
      'LISTEN  0      511    127.0.0.1:8080     0.0.0.0:*         users:(("bun",pid=4242,fd=19))',
      "LISTEN  0      128    [::]:5432          [::]:*",
    ].join("\n");

    expect(parseSsOutput(raw)).toEqual([
      { port: 5432, address: "::", pid: null, processName: "unknown", protocol: "tcp" },
      { port: 8080, address: "127.0.0.1", pid: 4242, processName: "bun", protocol: "tcp" },
    ]);
  });
});

describe("Windows tasklist and netstat parsers", () => {
  test("correlates PIDs from tasklist CSV with listening TCP ports", () => {
    const tasklist = [
      '"node.exe","2048","Console","1","45,000 K"',
      '"dotnet.exe","4096","Console","1","90,000 K"',
    ].join("\r\n");

    const pidNames = parseTasklistCsv(tasklist);
    expect(pidNames.get(2048)).toBe("node.exe");
    expect(pidNames.get(4096)).toBe("dotnet.exe");

    const netstat = [
      "Active Connections",
      "  Proto  Local Address          Foreign Address        State           PID",
      "  TCP    0.0.0.0:5000           0.0.0.0:0              LISTENING       4096",
      "  TCP    127.0.0.1:3000         0.0.0.0:0              LISTENING       2048",
      "  TCP    127.0.0.1:3000         127.0.0.1:51234        ESTABLISHED     2048",
    ].join("\r\n");

    expect(parseWindowsNetstat(netstat, pidNames)).toEqual([
      { port: 3000, address: "127.0.0.1", pid: 2048, processName: "node.exe", protocol: "tcp" },
      { port: 5000, address: "0.0.0.0", pid: 4096, processName: "dotnet.exe", protocol: "tcp" },
    ]);
  });
});
