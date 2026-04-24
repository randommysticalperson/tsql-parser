import { spawn, ChildProcess } from "child_process";
import path from "path";
import axios from "axios";

const DOTNET_PROJECT_PATH = path.join(
  process.cwd(),
  "dotnet-api",
  "SqlScriptDomApi"
);
const DOTNET_PORT = 5105;
const DOTNET_URL = `http://localhost:${DOTNET_PORT}`;

let dotnetProcess: ChildProcess | null = null;

export async function startDotnetApi(): Promise<void> {
  // Check if already running
  try {
    await axios.get(`${DOTNET_URL}/health`, { timeout: 1000 });
    console.log("[DotNet] API already running at", DOTNET_URL);
    return;
  } catch {
    // Not running, start it
  }

  console.log("[DotNet] Starting SqlScriptDOM API...");

  dotnetProcess = spawn(
    "dotnet",
    ["run", "--no-build", "-c", "Release", "--project", DOTNET_PROJECT_PATH],
    {
      env: {
        ...process.env,
        ASPNETCORE_URLS: `http://localhost:${DOTNET_PORT}`,
        ASPNETCORE_ENVIRONMENT: "Production",
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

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

  // Wait for the API to be ready (up to 30s)
  const maxWait = 30000;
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
  console.warn("[DotNet] API did not start within 30s — proceeding anyway");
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
