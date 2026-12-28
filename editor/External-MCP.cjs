// Keep the MCP client's stdio pipes attached to the bundled Electron runtime.
const { execFileSync, spawn } = require("node:child_process");
const { join } = require("node:path");

const readSettings = String.raw`
$ErrorActionPreference = 'Stop'
$env:PSModulePath = "$PSHOME\Modules"
$file = Join-Path $env:LOCALAPPDATA 'BabylonJS Editor MCP\connection.json'
$settings = Get-Content -Raw -LiteralPath $file | ConvertFrom-Json
$secret = ConvertTo-SecureString $settings.encryptedToken
@{port=$settings.port;token=[Net.NetworkCredential]::new('', $secret).Password} | ConvertTo-Json -Compress
`;

try {
	const powershell = join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
	const raw = execFileSync(powershell, ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(readSettings, "utf16le").toString("base64")], {
		cwd: __dirname,
		encoding: "utf8",
		windowsHide: true,
		stdio: ["ignore", "pipe", "pipe"],
	});
	const { port, token } = JSON.parse(raw);
	if (!Number.isInteger(port) || port < 1 || port > 65535 || typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token)) {
		throw new Error("Invalid local settings");
	}

	const editor = join(__dirname, "BabylonJS Editor.exe");
	const bridge = join(__dirname, "resources", "app.asar.unpacked", "build", "mcp", "index.mjs");
	const child = spawn(editor, [bridge], {
		cwd: __dirname,
		env: {
			...process.env,
			ELECTRON_RUN_AS_NODE: "1",
			BABYLONJS_EDITOR_MCP_URL: "http://127.0.0.1:" + port,
			BABYLONJS_EDITOR_MCP_TOKEN: token,
		},
		stdio: "inherit",
		windowsHide: true,
	});
	child.on("error", () => {
		console.error("Cannot launch the packaged editor MCP bridge.");
		process.exitCode = 1;
	});
	child.on("exit", (code) => {
		process.exitCode = code ?? 1;
	});
} catch {
	console.error("Cannot read the local MCP connection. Initialize it under the current Windows account.");
	process.exitCode = 1;
}
