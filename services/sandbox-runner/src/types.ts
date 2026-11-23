export type FileAction = 'CREATE' | 'UPDATE' | 'DELETE';

export interface FileChange {
  filePath: string;
  action: FileAction;
  content?: string;
}

export interface WorkspaceValidationResult {
  valid: boolean;
  sanitizedPath?: string;
  error?: string;
}

export interface ExecutionLimits {
  timeoutMs?: number;        // Default 60,000ms (1 min)
  maxOutputBytes?: number;   // Default 50KB (FR-31 truncation)
  memoryMb?: number;         // Default 1024MB
  cpuLimit?: number;         // Default 1.0 cores
}

export interface ExecutionResult {
  exitCode: number;          // Authoritative verdict (FR-16)
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
  truncated: boolean;
}
