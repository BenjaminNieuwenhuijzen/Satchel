import "server-only";
import { spawn } from "node:child_process";

/** Fout met een melding die aan de gebruiker getoond mag worden. */
export class ConvertError extends Error {
  constructor(
    message: string,
    readonly detail?: string,
  ) {
    super(message);
    this.name = "ConvertError";
  }
}

export type RunOptions = {
  cwd: string;
  timeoutMs: number;
  /** Map die het programma als thuismap krijgt (profielen, caches). */
  home?: string;
};

const MAX_CAPTURE = 64 * 1024;

/**
 * Start een extern conversieprogramma met een kale omgeving, een tijdslimiet
 * en een eigen procesgroep, zodat ook kindprocessen bij een time-out stoppen.
 * Argumenten gaan als lijst naar het programma; er komt geen shell aan te pas.
 */
export function run(
  bin: string,
  args: string[],
  options: RunOptions,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      cwd: options.cwd,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
      // Bewust geen omgevingsvariabelen van de server doorgeven (die kunnen geheimen bevatten).
      env: {
        PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
        HOME: options.home ?? options.cwd,
        TMPDIR: options.cwd,
        LANG: "C.UTF-8",
        LC_ALL: "C.UTF-8",
      } as unknown as NodeJS.ProcessEnv,
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;
    child.stdout.on("data", (chunk: Buffer) => {
      if (stdout.length < MAX_CAPTURE) stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < MAX_CAPTURE) stderr += chunk.toString("utf8");
    });

    const timer = setTimeout(() => {
      timedOut = true;
      killGroup(child.pid);
    }, options.timeoutMs);

    child.on("error", (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(
        error.code === "ENOENT"
          ? new ConvertError("Het conversieprogramma is niet geïnstalleerd op de server.", bin)
          : error,
      );
    });

    child.on("close", (code, signal) => {
      clearTimeout(timer);
      // Ruim eventuele achterblijvers in de procesgroep op.
      killGroup(child.pid);
      if (timedOut) {
        reject(new ConvertError("De conversie duurde te lang en is afgebroken."));
      } else if (code !== 0) {
        reject(
          new ConvertError(
            "Het bestand kon niet worden omgezet. Mogelijk is het beschadigd of heeft het een andere inhoud dan de extensie doet vermoeden.",
            `${bin} eindigde met ${signal ?? code}: ${stderr.trim().slice(-2000)}`,
          ),
        );
      } else {
        resolve({ stdout, stderr });
      }
    });
  });
}

function killGroup(pid: number | undefined): void {
  if (!pid) return;
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    // Procesgroep bestaat niet meer.
  }
}
