# Run next to the packaged Windows editor. Credentials stay outside the install directory.
[CmdletBinding(DefaultParameterSetName = 'Open')]
param(
    [Parameter(Mandatory, ParameterSetName = 'Initialize')][switch]$Initialize,
    [Parameter(ParameterSetName = 'Open')][string]$Project,
    [Parameter(ParameterSetName = 'Open')][string]$ProfilePath
)
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSEdition -eq 'Desktop') {
    $env:PSModulePath = "$PSHOME\Modules"
}
$editor = Join-Path $PSScriptRoot 'BabylonJS Editor.exe'
$module = Join-Path $PSScriptRoot 'resources\app.asar.unpacked\build\mcp\index.mjs'
$state = Join-Path $env:LOCALAPPDATA 'BabylonJS Editor MCP'
$file = Join-Path $state 'connection.json'
if (!(Test-Path -LiteralPath $editor -PathType Leaf) -or !(Test-Path -LiteralPath $module -PathType Leaf)) {
    throw 'Expected the packaged editor and MCP bridge beside this launcher.'
}

if ($Initialize) {
    [void][System.IO.Directory]::CreateDirectory($state)
    if (Test-Path -LiteralPath $file) { throw 'A connection already exists. Keep it for upgrades.' }
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $secret = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
    $protected = ConvertFrom-SecureString (ConvertTo-SecureString $secret -AsPlainText -Force)
    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
    try {
        $listener.Start()
        $port = $listener.LocalEndpoint.Port
    } finally { $listener.Stop() }
    $json = @{ port = $port; encryptedToken = $protected } | ConvertTo-Json -Compress
    $stream = [IO.File]::Open($file, 'CreateNew', 'Write', 'None')
    try {
        $data = [Text.Encoding]::UTF8.GetBytes($json)
        $stream.Write($data, 0, $data.Length)
    } finally { $stream.Dispose() }
    exit 0
}

if (!$Project) {
    Add-Type -AssemblyName System.Windows.Forms
    $picker = New-Object Windows.Forms.OpenFileDialog
    $picker.Title = 'Open a trusted project with external MCP access'
    $picker.Filter = 'Babylon.js project (*.bjseditor)|*.bjseditor'
    try {
        if ($picker.ShowDialog() -ne 'OK') { exit 0 }
        $Project = $picker.FileName
    } finally { $picker.Dispose() }
}
$projectFile = Get-Item -LiteralPath $Project
if ($projectFile.PSIsContainer -or $projectFile.Extension -ne '.bjseditor') { throw 'Expected a .bjseditor file.' }
if (!$ProfilePath) { $ProfilePath = Join-Path $state 'profile' }
if ($ProfilePath.Contains('"')) { throw 'Invalid profile directory.' }
$settings = Get-Content -LiteralPath $file -Raw | ConvertFrom-Json
$port = [int]$settings.port
$token = [Net.NetworkCredential]::new('', (ConvertTo-SecureString $settings.encryptedToken)).Password
if ($port -lt 1 -or $port -gt 65535 -or $token -notmatch '^[0-9a-f]{64}$') { throw 'Invalid MCP settings.' }

$info = [Diagnostics.ProcessStartInfo]::new()
$info.FileName = $editor
$info.WorkingDirectory = $PSScriptRoot
$info.UseShellExecute = $false
$info.EnvironmentVariables.Remove('BABYLON_CODEX_TEST_CONNECTION')
$info.EnvironmentVariables.Remove('BABYLONJS_EDITOR_MCP_CONNECTION')
$info.EnvironmentVariables.Remove('ELECTRON_RUN_AS_NODE')
$info.EnvironmentVariables['BABYLONJS_EDITOR_MCP_CONNECTION'] = @{ port = $port; token = $token } | ConvertTo-Json -Compress
$info.Arguments = '"--user-data-dir=' + $ProfilePath + '" "' + $projectFile.FullName + '"'
$child = [Diagnostics.Process]::Start($info)
$child.Id
