import { spawn, execSync, ChildProcess } from "child_process";
import path from "path";
import axios from "axios";
import fs from "fs";

const DOTNET_PORT = 5105;
const DOTNET_URL = `http://localhost:${DOTNET_PORT}`;

// Pre-built framework-dependent binary (tracked in git, runs with dotnet exec)
const BINARY_DIR = path.join(
  process.cwd(),
  "dotnet-api",
  "SqlScriptDomApi",
  "bin",
  "Release",
  "net8.0"
);
const BINARY_PATH = path.join(BINARY_DIR, "SqlScriptDomApi");
const DLL_PATH = path.join(BINARY_DIR, "SqlScriptDomApi.dll");

// Source project path (for `dotnet run` fallback in dev)
const PROJECT_PATH = path.join(
  process.cwd(),
  "dotnet-api",
  "SqlScriptDomApi"
);

let dotnetProcess: ChildProcess | null = null;

/** Check whether the `dotnet` runtime is available on PATH */
function isDotnetAvailable(): boolean {
  const candidates = [
    "dotnet",
    "/usr/bin/dotnet",
    "/usr/share/dotnet/dotnet",
    "/usr/local/share/dotnet/dotnet",
  ];
  for (const candidate of candidates) {
    try {
      execSync(`${candidate} --version`, { stdio: "ignore" });
      return true;
    } catch {
      // try next
    }
  }
  return false;
}

/** Find the dotnet executable, trying common locations */
function getDotnetExecutable(): string {
  const candidates = [
    "dotnet",
    "/usr/bin/dotnet",
    "/usr/share/dotnet/dotnet",
    "/usr/local/share/dotnet/dotnet",
  ];
  for (const candidate of candidates) {
    try {
      execSync(`${candidate} --version`, { stdio: "ignore" });
      return candidate;
    } catch {
      // try next
    }
  }
  return "dotnet";
}

/** Install .NET 8 ASP.NET Core runtime via Microsoft's install script */
async function installDotnetRuntime(): Promise<void> {
  console.log("[DotNet] .NET runtime not found — installing .NET 8 ASP.NET Core runtime...");
  try {
    execSync(
      `curl -fsSL https://dot.net/v1/dotnet-install.sh | bash -s -- --channel 8.0 --runtime aspnetcore --install-dir /usr/local/share/dotnet`,
      { stdio: "inherit", timeout: 120_000 }
    );
    // Symlink so it's on PATH
    try {
      execSync("ln -sf /usr/local/share/dotnet/dotnet /usr/local/bin/dotnet", { stdio: "ignore" });
    } catch { /* ignore */ }
    process.env.PATH = `/usr/local/share/dotnet:/usr/local/bin:${process.env.PATH}`;
    console.log("[DotNet] .NET 8 runtime installed successfully");
  } catch (err) {
    console.error("[DotNet] Failed to install .NET runtime:", err);
    throw err;
  }
}

export async function startDotnetApi(): Promise<void> {
  // Check if already running
  try {
    await axios.get(`${DOTNET_URL}/health`, { timeout: 1000 });
    console.log("[DotNet] API already running at", DOTNET_URL);
    return;
  } catch {
    // Not running, start it
  }

  // Install .NET runtime if not present
  if (!isDotnetAvailable()) {
    try {
      await installDotnetRuntime();
    } catch {
      console.error("[DotNet] Cannot start API without .NET runtime");
      return;
    }
  }

  const dotnetExe = getDotnetExecutable();

  // Determine how to launch:
  // 1. If the native binary exists and is executable → run it directly (fastest)
  // 2. Else if the .dll exists → use `dotnet SqlScriptDomApi.dll`
  // 3. Else fall back to `dotnet run --project` (dev only)
  let spawnArgs: [string, string[]];

  if (fs.existsSync(BINARY_PATH)) {
    // Native binary — run directly, no dotnet prefix needed
    console.log("[DotNet] Starting via native binary:", BINARY_PATH);
    spawnArgs = [BINARY_PATH, []];
  } else if (fs.existsSync(DLL_PATH)) {
    // Framework-dependent DLL — use dotnet exec
    console.log("[DotNet] Starting via dotnet exec:", DLL_PATH);
    spawnArgs = [dotnetExe, [DLL_PATH]];
  } else {
    // Fallback: dotnet run (requires SDK)
    console.log("[DotNet] Starting via dotnet run:", PROJECT_PATH);
    spawnArgs = [dotnetExe, ["run", "--no-build", "-c", "Release", "--project", PROJECT_PATH]];
  }

  dotnetProcess = spawn(spawnArgs[0], spawnArgs[1], {
    env: {
      ...process.env,
      ASPNETCORE_URLS: `http://localhost:${DOTNET_PORT}`,
      ASPNETCORE_ENVIRONMENT: "Production",
      DOTNET_RUNNING_IN_CONTAINER: "true",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  dotnetProcess.stdout?.on("data", (data: Buffer) => {
    const msg = data.toString().trim();
    if (msg) console.log(`[DotNet] ${msg}`);
  });

  dotnetProcess.stderr?.on("data", (data: Buffer) => {
    const msg = data.toString().trim();
    if (msg) console.error(`[DotNet] ERR: ${msg}`);
  });

  dotnetProcess.on("exit", (code) => {
    console.log(`[DotNet] Process exited with code ${code}`);
    dotnetProcess = null;
  });

  // Wait for the API to be ready (up to 60s)
  const maxWait = 60_000;
  const interval = 500;
  let waited = 0;
  while (waited < maxWait) {
    await new Promise((r) => setTimeout(r, interval));
    waited += interval;
    try {
      await axios.get(`${DOTNET_URL}/health`, { timeout: 1000 });
      console.log(`[DotNet] API ready at ${DOTNET_URL} (waited ${waited}ms)`);
      return;
    } catch {
      // still starting
    }
  }
  console.warn("[DotNet] API did not start within 60s — proceeding anyway");
}

export function stopDotnetApi(): void {
  if (dotnetProcess) {
    dotnetProcess.kill();
    dotnetProcess = null;
  }
}

process.on("exit", stopDotnetApi);
process.on("SIGINT", () => {
  stopDotnetApi();
  process.exit(0);
});
process.on("SIGTERM", () => {
  stopDotnetApi();
  process.exit(0);
});
