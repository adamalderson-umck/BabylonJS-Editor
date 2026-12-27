import { randomBytes } from "node:crypto";
import { describe, expect, test, vi } from "vitest";

import { takeExternalMcpConnection } from "../../src/mcp/external";

describe("external MCP launch settings", () => {
	test("leaves external access off by default", () => {
		expect(takeExternalMcpConnection({})).toBeUndefined();
	});

	test.each(["BABYLONJS_EDITOR_MCP_CONNECTION", "BABYLON_CODEX_TEST_CONNECTION"])("consumes %s without passing the secret to child processes", (name) => {
		const connection = { port: 48291, token: randomBytes(32).toString("hex") };
		const env = { [name]: JSON.stringify(connection), PATH: "unchanged" };
		expect(takeExternalMcpConnection(env)).toEqual(connection);
		expect(env).toEqual({ PATH: "unchanged" });
	});

	test("rejects invalid settings without logging secrets or falling back to legacy settings", () => {
		const token = randomBytes(32).toString("hex");
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		try {
			for (const raw of [
				token,
				"null",
				...[0, -1, 65536, 1.5, "3712"].map((port) => JSON.stringify({ port, token })),
				...["", "invalid", null].map((value) => JSON.stringify({ port: 3712, token: value })),
			]) {
				const env = { BABYLONJS_EDITOR_MCP_CONNECTION: raw, BABYLON_CODEX_TEST_CONNECTION: JSON.stringify({ port: 3712, token }) };
				expect(takeExternalMcpConnection(env)).toBeUndefined();
				expect(env).toEqual({});
			}
			expect(JSON.stringify(log.mock.calls)).not.toContain(token);
		} finally {
			log.mockRestore();
		}
	});
});
