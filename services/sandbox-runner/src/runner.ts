import { spawn } from 'node:child_process';
import type { ExecutionLimits, ExecutionResult } from './types.ts';

export interface RunCommandOptions {
  cwd: string;
  command: string;
  args?: string[];
  limits?: ExecutionLimits;
  allowNetwork?: boolean; // Default false (FR-29)
  useDocker?: boolean;    // When true, wraps in docker run with cgroups & network isolation
  dockerImage?: string;   // Default node:20-alpine
}

export class SandboxRunner {
  private defaultLimits: Required<ExecutionLimits> = {
    timeoutMs: 60_000,
    maxOutputBytes: 50 * 1024, // 50 KB output truncation (FR-31)
    memoryMb: 1024,
    cpuLimit: 1.0,
  };

  /**
   * Executes a command within execution limits, output truncation, and authoritative exit code capture.
   * FR-16: Authoritative exit code verdict
   * FR-28: Resource limits (CPU/Memory/Time)
   * FR-29: Network isolation
   * FR-31: Truncation
   */
  public async execute(options: RunCommandOptions): Promise<ExecutionResult> {
    const limits = { ...this.defaultLimits, ...options.limits };
    const startTime = Date.now();

    let executable = options.command;
    let spawnArgs = options.args || [];

    // If running in containerized sandbox mode (FR-28, FR-29, FR-30, NFR-13)
    if (options.useDocker) {
      const dockerImage = options.dockerImage || 'node:20-alpine';
      const containerName = `tf-sandbox-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const networkFlag = options.allowNetwork ? 'bridge' : 'none';

      executable = 'docker';
      spawnArgs = [
        'run',
        '--rm',                                         // NFR-13: Auto-cleanup on exit
        '--name', containerName,
        '--network', networkFlag,                       // FR-29: No network by default
        '--memory', `${limits.memoryMb}m`,              // FR-28: Memory limit
        '--cpus', `${limits.cpuLimit}`,                 // FR-28: CPU limit
        '-v', `${options.cwd}:/workspace:rw`,           // Isolated project workspace only (FR-30)
        '-w', '/workspace',
        '--cap-drop', 'ALL',                            // Security hardening
        dockerImage,
        'sh', '-c',
        `${options.command} ${options.args ? options.args.join(' ') : ''}`.trim(),
      ];
    }

    return new Promise<ExecutionResult>((resolve) => {
      let stdoutAcc = '';
      let stderrAcc = '';
      let truncated = false;
      let timedOut = false;

      const child = spawn(executable, spawnArgs, {
        cwd: options.useDocker ? undefined : options.cwd,
        env: {
          PATH: process.env.PATH,
          NODE_ENV: 'test',
          CI: 'true',
        },
      });

      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, limits.timeoutMs);

      child.stdout?.on('data', (data: Buffer) => {
        if (stdoutAcc.length < limits.maxOutputBytes) {
          stdoutAcc += data.toString('utf8');
          if (stdoutAcc.length > limits.maxOutputBytes) {
            stdoutAcc = stdoutAcc.slice(0, limits.maxOutputBytes);
            truncated = true;
          }
        } else {
          truncated = true;
        }
      });

      child.stderr?.on('data', (data: Buffer) => {
        if (stderrAcc.length < limits.maxOutputBytes) {
          stderrAcc += data.toString('utf8');
          if (stderrAcc.length > limits.maxOutputBytes) {
            stderrAcc = stderrAcc.slice(0, limits.maxOutputBytes);
            truncated = true;
          }
        } else {
          truncated = true;
        }
      });

      child.on('error', (err: Error) => {
        clearTimeout(timer);
        resolve({
          exitCode: 1,
          stdout: stdoutAcc,
          stderr: `${stderrAcc}\n[Execution Error]: ${err.message}`.trim(),
          durationMs: Date.now() - startTime,
          timedOut,
          truncated,
        });
      });

      child.on('close', (code: number | null) => {
        clearTimeout(timer);
        const durationMs = Date.now() - startTime;
        // Non-zero or killed by signal is failure (FR-16)
        const finalExitCode = timedOut ? 124 : (code ?? 1);

        resolve({
          exitCode: finalExitCode,
          stdout: stdoutAcc,
          stderr: stderrAcc,
          durationMs,
          timedOut,
          truncated,
        });
      });
    });
  }
}
