import type { Buffer } from "node:buffer";
export function authenticate(
  data: Buffer,
  signature: Buffer,
  pem: string,
  now?: number,
): {
  version: string;
  from: string;
  channel: string;
  security: boolean;
  expires: number;
  sha256: string;
};
export function discover(
  current: string,
  publicKey: string,
  track: string,
  read: undefined,
  exact: undefined,
  metadataOnly: true,
): Promise<{ data: Buffer; signature: Buffer } | null>;
