export interface IExternalMcpConnection {
	port: number;
	token: string;
}

/** Consume launch credentials before Electron starts renderers or project tools. */
export function takeExternalMcpConnection(env: NodeJS.ProcessEnv): IExternalMcpConnection | undefined {
	const raw = env.BABYLONJS_EDITOR_MCP_CONNECTION ?? env.BABYLON_CODEX_TEST_CONNECTION;
	delete env.BABYLONJS_EDITOR_MCP_CONNECTION;
	delete env.BABYLON_CODEX_TEST_CONNECTION;
	if (raw === undefined) {
		return;
	}

	try {
		const { port, token } = JSON.parse(raw);
		if (Number.isInteger(port) && port >= 1 && port <= 65535 && typeof token === "string" && /^[a-f0-9]{64}$/i.test(token)) {
			return { port, token };
		}
	} catch {
		// Do not print parsing errors, which can contain part of the token.
	}

	console.error("External MCP disabled. Expected a TCP port and a 32-byte hexadecimal token.");
}
