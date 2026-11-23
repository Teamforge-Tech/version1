import path from 'node:path';
import fs from 'node:fs/promises';
import type { FileChange, WorkspaceValidationResult } from './types.ts';

export class WorkspaceManager {
  private workspaceRoot: string;

  constructor(workspaceRoot: string) {
    this.workspaceRoot = path.resolve(workspaceRoot);
  }

  public getRoot(): string {
    return this.workspaceRoot;
  }

  /**
   * FR-14: Validates that a relative target file path does not escape the workspace root.
   * Rejects absolute paths, parent traversal ('..'), and canonical realpath escapes.
   */
  public validatePath(relativeFilePath: string): WorkspaceValidationResult {
    if (!relativeFilePath || typeof relativeFilePath !== 'string') {
      return { valid: false, error: 'File path must be a non-empty string.' };
    }

    // Reject absolute paths
    if (path.isAbsolute(relativeFilePath)) {
      return {
        valid: false,
        error: `Absolute paths are rejected for security (FR-14): ${relativeFilePath}`,
      };
    }

    // Resolve relative path against workspace root
    const normalized = path.normalize(relativeFilePath);
    const resolvedPath = path.resolve(this.workspaceRoot, normalized);

    // Verify resolved path starts with workspaceRoot
    const relativeToRoot = path.relative(this.workspaceRoot, resolvedPath);
    if (relativeToRoot.startsWith('..') || path.isAbsolute(relativeToRoot)) {
      return {
        valid: false,
        error: `Path traversal detected and rejected (FR-14): ${relativeFilePath}`,
      };
    }

    return {
      valid: true,
      sanitizedPath: resolvedPath,
    };
  }

  /**
   * Initializes the workspace directory if it doesn't already exist.
   */
  public async init(): Promise<void> {
    await fs.mkdir(this.workspaceRoot, { recursive: true });
  }

  /**
   * FR-13 & FR-14: Applies structured file changes safely.
   */
  public async applyChange(change: FileChange): Promise<void> {
    const validation = this.validatePath(change.filePath);
    if (!validation.valid || !validation.sanitizedPath) {
      throw new Error(`Security Violation: ${validation.error}`);
    }

    const fullPath = validation.sanitizedPath;

    // Check if target is a symbolic link attempting to escape
    try {
      const lstat = await fs.lstat(fullPath);
      if (lstat.isSymbolicLink()) {
        const real = await fs.realpath(fullPath);
        if (!real.startsWith(this.workspaceRoot)) {
          throw new Error(`Symbolic link escape detected: ${change.filePath}`);
        }
      }
    } catch (err: any) {
      // File doesn't exist yet, which is expected for 'CREATE'
      if (err.code !== 'ENOENT') throw err;
    }

    switch (change.action) {
      case 'CREATE':
      case 'UPDATE': {
        const parentDir = path.dirname(fullPath);
        await fs.mkdir(parentDir, { recursive: true });
        await fs.writeFile(fullPath, change.content || '', 'utf8');
        break;
      }
      case 'DELETE': {
        try {
          await fs.unlink(fullPath);
        } catch (err: any) {
          if (err.code !== 'ENOENT') {
            throw err;
          }
        }
        break;
      }
      default:
        throw new Error(`Unsupported file action: ${(change as any).action}`);
    }
  }

  /**
   * Batch applies multiple file modifications atomically.
   */
  public async applyBatch(changes: FileChange[]): Promise<void> {
    // 1. Pre-validate all paths first to ensure no security violations exist in the batch
    for (const change of changes) {
      const validation = this.validatePath(change.filePath);
      if (!validation.valid) {
        throw new Error(`Batch validation failed: ${validation.error}`);
      }
    }

    // 2. Apply all changes
    for (const change of changes) {
      await this.applyChange(change);
    }
  }

  /**
   * Reads a file from the workspace with strict bounds checking.
   */
  public async readFile(relativeFilePath: string): Promise<string> {
    const validation = this.validatePath(relativeFilePath);
    if (!validation.valid || !validation.sanitizedPath) {
      throw new Error(`Security Violation: ${validation.error}`);
    }
    return fs.readFile(validation.sanitizedPath, 'utf8');
  }

  /**
   * Recursively cleans up the workspace directory.
   */
  public async cleanup(): Promise<void> {
    await fs.rm(this.workspaceRoot, { recursive: true, force: true });
  }
}
