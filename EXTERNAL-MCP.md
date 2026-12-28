# External MCP for Babylon.js Editor 5.5.3

This fork starts from upstream tag `v5.5.3` (e3fce2ce). It removes the editor's automatic update check. Review and build upstream changes manually. Development launches leave the installed editor's URL registration alone.

## Windows source build

Use Yarn Classic 1.22.22 on PATH. Start with the upstream build instructions. If Windows fails while the two plugin copies of node-pty generate the same Visual Studio solution, the following sequence worked with Node 24.14.0 on Windows x64. It uses the supplied Windows binaries for development. Run it from a clean checkout at the repository root.

```powershell
yarn install --frozen-lockfile --ignore-scripts --non-interactive
node node_modules/electron/install.js
yarn workspace babylonjs-editor postinstall
yarn workspace babylonjs-editor-plugins postinstall
node postinstall.mjs
yarn build
yarn workspace babylonjs-editor test
```

The workspace setup steps remove shadow copies of older packages so TypeScript resolves this checkout's editor and tools. This procedure validates a source build. Installer packaging and signing have separate prerequisites.

## Local Windows x64 package

After the source build, put the Windows versions of `ffmpeg.exe`, `ffplay.exe`, and `ffprobe.exe` in the ignored `editor/bin/` directory for media features. Use the binaries from your existing installation or a compatible distribution. Run this command at the repository root on Windows x64.

```powershell
node build.mjs --noSign --x64 --localMcp
```

This clears the previous packaging output and builds an unsigned application directory at `editor/electron-packages/win-unpacked`. It uses the shipped native prebuilds and skips executable signing and resource editing. The editor icon is included separately. Copy the whole directory to a permanent per-user location such as `%LOCALAPPDATA%\Programs\BabylonJS Editor MCP`. Keep the application separate from the checkout.

From the installed directory, initialize the local connection once under the Windows account that runs Codex and the editor.

```powershell
powershell.exe -NoProfile -NonInteractive -File .\External-MCP.ps1 -Initialize
```

The launcher stores a random loopback port and a Windows-protected token in `%LOCALAPPDATA%\BabylonJS Editor MCP\connection.json`. Keep that file outside Git. Upgrades reuse it. The two launch modes are independent.

- Run `BabylonJS Editor.exe` for the normal dashboard without external access.
- Run `powershell.exe -NoProfile -STA -File .\External-MCP.ps1` to select a trusted project, or supply `-Project` with its absolute path. This mode uses a separate editor profile. Close the previous MCP editor before connecting another project. A connected client can run editor scripts and modify the scene.

Configure the Codex stdio server with absolute paths. Replace the sample username and Node path as needed. Set the working directory to the installed application so that the bridge does not retain a handle to the current project. Restart Codex after changing the registration.

```toml
[mcp_servers.babylonjs-editor]
command = 'C:\Program Files\nodejs\node.exe'
args = ['C:\Users\YOUR_ACCOUNT\AppData\Local\Programs\BabylonJS Editor MCP\External-MCP.cjs']
cwd = 'C:\Users\YOUR_ACCOUNT\AppData\Local\Programs\BabylonJS Editor MCP'
```

The Node launcher reads the protected local settings through Windows PowerShell and passes them to the packaged MCP bridge. Keep the token out of the Codex configuration. Verify the connection using the scene check below before retiring an older installation.

## Run a trusted project with an external client

An ordinary launch keeps external access off. Start an editor process with a project file on the command line and `BABYLONJS_EDITOR_MCP_CONNECTION` set to JSON containing a TCP port (1–65535) and a random 32-byte token encoded as 64 hexadecimal characters. The legacy `BABYLON_CODEX_TEST_CONNECTION` variable works when the new one is absent. The editor consumes both variables at startup. Invalid settings leave the external listener disabled.

The following PowerShell 7 example uses a fresh token for one session. Set the project path first. Use an unused port and a separate profile. Only launch trusted projects. The client can modify scenes and run editor scripts.

```powershell
$project = (Resolve-Path -LiteralPath '.\path\to\project.bjseditor').Path
$port = 48319
$token = [Convert]::ToHexString([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
$profile = Join-Path $env:LOCALAPPDATA 'BabylonEditor-ExternalMCP'
$env:BABYLONJS_EDITOR_MCP_CONNECTION = @{ port = $port; token = $token } | ConvertTo-Json -Compress
try {
    Start-Process -FilePath "$PWD\node_modules\electron\dist\electron.exe" -WorkingDirectory $PWD -ArgumentList @('editor', ('"--user-data-dir=' + $profile + '"'), ('"' + $project + '"'))
} finally {
    Remove-Item Env:BABYLONJS_EDITOR_MCP_CONNECTION
}
```

After the scene loads, have the MCP client launch the bundled stdio bridge with these settings. Pass credentials only to the bridge process. Keep tokens and machine-specific paths out of version control.

| Setting | Value |
| --- | --- |
| Working directory | Absolute path to this checkout |
| Command | Node.js |
| Argument | Absolute path to `editor/build/mcp/index.mjs` |
| `BABYLONJS_EDITOR_MCP_URL` | `http://127.0.0.1:48319` using the chosen port |
| `BABYLONJS_EDITOR_MCP_TOKEN` | Exact value of `$token` from this session |

For a packaged build the bridge lives under `resources/app.asar.unpacked/build/mcp/index.mjs`. The editor's built-in assistant manages its own connection. Dashboard windows receive no external credentials. Switching projects in the connected window closes its listener. Relaunch with a fresh connection to automate another project.

## Verify

Use a disposable vanilla template. Confirm an unauthenticated POST to the listener returns HTTP 401. In the connected client call `get_scene_hierarchy`, create a named box with `create_primitive_mesh` at `[17, 29, 43]`, then read its world center with `get_mesh_bounding_info`. Close the test project without saving.
