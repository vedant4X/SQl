import { NextResponse } from "next/server";

export interface ApiResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    fields?: Record<string, string>;
    requestId?: string;
  };
}

export function apiSuccess<T>(data: T, status = 200, headers?: HeadersInit): NextResponse<ApiResponse<T>> {
  return NextResponse.json({ ok: true, data }, { status, headers });
}

export function apiError(
  message: string,
  status = 400,
  code = "BAD_REQUEST",
  fields?: Record<string, string>,
  headers?: HeadersInit,
  requestId?: string
): NextResponse<ApiResponse<never>> {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message,
        ...(fields ? { fields } : {}),
        ...(requestId ? { requestId } : {}),
      },
    },
    { status, headers }
  );
}
