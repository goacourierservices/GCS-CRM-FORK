import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Parses dotenv-formatted text into key-value pairs without external dependencies.
 * Handles comments, `export ` prefixes, single/double quotes, and escaped newlines.
 */
export function parseEnvContent(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const line = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;

    const key = line.slice(0, eqIdx).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let value = line.slice(eqIdx + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      const quote = value[0];
      value = value.slice(1, -1);
      if (quote === '"') {
        value = value
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '\r')
          .replace(/\\t/g, '\t')
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\');
      }
    } else {
      const inlineComment = value.search(/\s+#/);
      if (inlineComment !== -1) {
        value = value.slice(0, inlineComment).trim();
      }
    }

    result[key] = value;
  }

  return result;
}

/**
 * Loads `.env` and `.env.local` from `rootDir` into `process.env`.
 * Platform-injected variables already present in `process.env` always take precedence.
 */
export function loadEnvFiles(
  rootDir: string,
  fileNames: string[] = ['.env', '.env.local']
): string[] {
  const preExistingKeys = new Set(
    Object.keys(process.env).filter((k) => process.env[k] !== undefined)
  );
  const loadedFiles: string[] = [];

  for (const fileName of fileNames) {
    const filePath = resolve(rootDir, fileName);
    if (!existsSync(filePath)) continue;

    const parsed = parseEnvContent(readFileSync(filePath, 'utf-8'));
    for (const [key, value] of Object.entries(parsed)) {
      if (preExistingKeys.has(key)) continue;
      process.env[key] = value;
    }
    loadedFiles.push(fileName);
  }

  return loadedFiles;
}
