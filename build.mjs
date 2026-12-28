import { join } from "node:path";
import { rm } from "node:fs/promises";
import { platform, arch } from "node:os";
import { execSync } from "node:child_process";

import dotEnv from "dotenv";
import yargs from "minimist";
import Builder from "electron-builder";

import packageJson from "./editor/package.json" with { type: "json" };

dotEnv.config();
const args = yargs(process.argv.slice(2));

const architecture = arch();
const localWindows = platform() === "win32" && args.localMcp === true;

function build({ x64, arm64 } = options) {
	return Builder.build({
		x64,
		arm64,
		projectDir: "./editor",
		config: {
			protocols: packageJson.build.protocols,
			// Use the bundled Windows x64 prebuilds without rebuilding unrelated plugin dependencies.
			...(localWindows ? { npmRebuild: false } : {}),
			publish: {
				provider: "generic",
				url: `https://babylonjs-editor.fra1.cdn.digitaloceanspaces.com/updates/${platform() === "darwin" && architecture === "x64" ? "x64/" : ""}`,
			},
			mac:
				platform() !== "darwin"
					? null
					: {
							hardenedRuntime: true,
							appId: "com.babylonjs.editor",
							notarize: args.noSign ? false : true,
							identity: args.noSign ? null : undefined,
						},
			win: {
				target: localWindows ? "dir" : "nsis",
				...(localWindows ? { signAndEditExecutable: false } : {}),
				verifyUpdateCodeSignature: false,
				forceCodeSigning: args.noSign ? false : true,
				signtoolOptions: args.noSign
					? undefined
					: {
							sign: (configuration) => {
								if (configuration.path) {
									execSync(`smctl.exe sign --keypair-alias=${process.env.KEYPAIR_ALIAS} --input "${String(configuration.path)}"`);
								}
							},
							publisherName: "cesharpe",
							signingHashAlgorithms: ["sha256"],
							rfc3161TimeStampServer: "http://timestamp.digicert.com",
						},
			},
			fileAssociations: [
				{
					ext: "bjseditor",
					name: "Babylon.js Editor Project",
				},
			],
			appId: localWindows ? "com.babylonjs.editor.externalmcp" : "com.babylonjs.editor",
			productName: "BabylonJS Editor",
			icon: "./icons/babylonjs_icon",
			directories: {
				output: "./electron-packages/",
			},
			nsis: {
				oneClick: false,
				allowToChangeInstallationDirectory: true,
			},
			linux: {
				target: "AppImage",
			},
			asar: true,
			compression: "normal",
			extraFiles: ["bin/**", "templates/**", ...(localWindows ? ["External-MCP.ps1", "External-MCP.cjs", "icons/babylonjs_icon.ico"] : [])],
			files: ["./build/**", "./fonts/**", "./assets/**", "./index.html"],
			asarUnpack: ["**/node_modules/sharp/**/*", "**/node_modules/@img/**/*", "build/mcp/**/*", "build/assistant/**/*"],
		},
	});
}

// Remove old build
await rm(join(import.meta.dirname, "editor/electron-packages"), {
	force: true,
	recursive: true,
});

// Create build(s)
if (args.x64 || args.arm64) {
	await build({
		x64: args.x64,
		arm64: args.arm64,
	});
} else {
	const x64 = architecture === "x64";
	const arm64 = architecture === "arm64";

	await build({ x64, arm64 });
}
