import crypto from "node:crypto";
import type { NextResponse } from "next/server";
import { getSessionFromRequest } from "@/server/auth/session";
import {
  getGuestCookieOptions,
  getGuestIdFromRequest,
} from "@/server/auth/guest";
import {
  getSandboxQuotas,
  type ProvisionedSandbox,
  type SandboxOwnerType,
} from "./provisioner";
import type { SandboxUsageSnapshot } from "./runner";

export interface PlaygroundIdentity {
  ownerType: SandboxOwnerType;
  ownerId: string;
  mintedGuestId: string | null;
}

export async function resolvePlaygroundIdentity(
  req: Request,
  allowMintGuest: boolean
): Promise<PlaygroundIdentity | null> {
  const session = await getSessionFromRequest(req);
  if (session) {
    return {
      ownerType: "user",
      ownerId: session.userId,
      mintedGuestId: null,
    };
  }

  const existingGuestId = getGuestIdFromRequest(req);
  if (existingGuestId) {
    return {
      ownerType: "guest",
      ownerId: existingGuestId,
      mintedGuestId: null,
    };
  }

  if (!allowMintGuest) {
    return null;
  }

  const newGuestId = crypto.randomUUID();
  return {
    ownerType: "guest",
    ownerId: newGuestId,
    mintedGuestId: newGuestId,
  };
}

export function attachMintedGuestCookie<T>(
  res: NextResponse<T>,
  mintedGuestId: string | null
): NextResponse<T> {
  if (!mintedGuestId) return res;
  const opts = getGuestCookieOptions();
  res.cookies.set(opts.name, mintedGuestId, opts);
  return res;
}

export function serializeSandboxState(
  sandbox: Pick<ProvisionedSandbox, "id" | "ownerType">,
  usage: SandboxUsageSnapshot
) {
  const quotas = getSandboxQuotas(sandbox.ownerType);
  return {
    id: sandbox.id,
    ownerType: sandbox.ownerType,
    tableCount: usage.tableCount,
    maxTables: quotas.maxTables,
    storageBytesUsed: usage.usedBytes,
    maxBytes: quotas.maxBytes,
    tables: usage.tables,
  };
}
