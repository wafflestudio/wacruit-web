import { getToken, refreshTokens, deleteToken } from "./auth/auth.api";
import { BASE_URL } from "./environment";

const defaultCommonHeader = {};

const authorizedHeader = (token: string | null) => {
  if (token === null) {
    return undefined;
  }
  return {
    Authorization: `Bearer ${token}`,
  };
};

const defaultPostHeader = {
  "Content-Type": "application/json",
};

const safelyReturnResponse = (res: Response) =>
  res.ok
    ? res.status === 204
      ? Promise.resolve(res)
      : res.json()
    : Promise.reject(res);

// 401 발생 시: refresh → 새 토큰으로 재시도 → refresh도 실패하면 로그인 페이지로
const withTokenRefresh = async (
  request: () => Promise<Response>,
  authorized: boolean,
): Promise<Response> => {
  const res = await request();
  if (res.status === 401 && authorized) {
    try {
      await refreshTokens();
      return request();
    } catch {
      deleteToken();

      const from = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      window.location.href = `/login?redirect=${encodeURIComponent(from)}`;
      return Promise.reject(res);
    }
  }
  return res;
};

// 유효한 토큰인데도 거부당한 경우 = 계정에 권한이 없는 경우
export const isForbiddenError = (error: unknown): boolean =>
  error instanceof Response && (error.status === 403 || error.status === 401);

export const getRequest = <Response>(
  url: string,
  header: HeadersInit = {},
  authorized = true,
): Promise<Response> =>
  withTokenRefresh(
    () =>
      fetch(`${BASE_URL}${url}`, {
        headers: {
          ...defaultCommonHeader,
          ...header,
          ...(authorized ? authorizedHeader(getToken()) : {}),
        },
      }),
    authorized,
  ).then(safelyReturnResponse);

export const postRequest = <Response>(
  url: string,
  body: object,
  header: HeadersInit = {},
  authorized = true,
): Promise<Response> =>
  withTokenRefresh(
    () =>
      fetch(`${BASE_URL}${url}`, {
        method: "POST",
        headers: {
          ...defaultCommonHeader,
          ...defaultPostHeader,
          ...header,
          ...(authorized ? authorizedHeader(getToken()) : {}),
        },
        body: JSON.stringify(body),
      }),
    authorized,
  ).then(safelyReturnResponse);

export const putRequest = <Response>(
  url: string,
  body: object,
  header: HeadersInit = {},
  authorized = true,
): Promise<Response> =>
  withTokenRefresh(
    () =>
      fetch(`${BASE_URL}${url}`, {
        method: "PUT",
        headers: {
          ...defaultCommonHeader,
          ...defaultPostHeader,
          ...header,
          ...(authorized ? authorizedHeader(getToken()) : {}),
        },
        body: JSON.stringify(body),
      }),
    authorized,
  ).then(safelyReturnResponse);

export const patchRequest = <Response>(
  url: string,
  body: object,
  header: HeadersInit = {},
  authorized = true,
): Promise<Response> =>
  withTokenRefresh(
    () =>
      fetch(`${BASE_URL}${url}`, {
        method: "PATCH",
        headers: {
          ...defaultCommonHeader,
          ...defaultPostHeader,
          ...header,
          ...(authorized ? authorizedHeader(getToken()) : {}),
        },
        body: JSON.stringify(body),
      }),
    authorized,
  ).then(safelyReturnResponse);

export const deleteRequest = <Response>(
  url: string,
  body: object,
  header: HeadersInit = {},
  authorized = true,
): Promise<Response> =>
  withTokenRefresh(
    () =>
      fetch(`${BASE_URL}${url}`, {
        method: "DELETE",
        headers: {
          ...defaultCommonHeader,
          ...defaultPostHeader,
          ...header,
          ...(authorized ? authorizedHeader(getToken()) : {}),
        },
        body: JSON.stringify(body),
      }),
    authorized,
  ).then(safelyReturnResponse);

// EventSource API는 POST를 지원하지 않기 때문에 대충 파싱한다
export const sseRequest = <Response extends { type: string; data: unknown }>(
  url: string,
  body: object,
  header: HeadersInit = {},
  authorized = true,
  method: "GET" | "POST" = "POST",
  signal?: AbortSignal,
): AsyncIterable<Response> => ({
  async *[Symbol.asyncIterator]() {
    const response = await fetch(`${BASE_URL}${url}`, {
      method,
      signal,
      headers: {
        ...defaultCommonHeader,
        ...defaultPostHeader,
        ...header,
        ...(authorized ? authorizedHeader(getToken()) : {}),
      },
      body: method === "POST" ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      throw response;
    }
    if (!response.body) {
      throw new Error("No body");
    }
    const reader = response.body
      .pipeThrough(new TextDecoderStream(), { preventAbort: true })
      .getReader();

    for await (const event of parseEvent(reader)) {
      yield {
        type: event.type,
        data: tryParseData(event.data),
      } as Response;
    }
  },
});

function tryParseData(data: string) {
  try {
    return JSON.parse(data);
  } catch {
    return data;
  }
}

async function* parseLine(reader: ReadableStreamDefaultReader<string>) {
  let lastLine = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = (lastLine + value).split(/\r\n/g);
    lastLine = lines.pop() || "";
    for (const line of lines) {
      yield line;
    }
  }
}

async function* parseEvent(reader: ReadableStreamDefaultReader<string>) {
  let lines = [];
  for await (const line of parseLine(reader)) {
    if (line.length > 0) lines.push(line);
    else {
      const type = removeFirstSpace(
        lines.find((line) => line.startsWith("event:"))?.slice(6) ?? "unknown",
      );
      const data = lines
        .filter((line) => line.startsWith("data:"))
        .map((line) => removeFirstSpace(line.slice(5)))
        .join("\n");
      yield { type, data };
      lines = [];
    }
  }
}

function removeFirstSpace(str: string) {
  return str.startsWith(" ") ? str.slice(1) : str;
}

export const encodeQueryParams = ({
  params,
}: {
  params: Record<
    string,
    | string
    | number
    | boolean
    | string[]
    | number[]
    | boolean[]
    | null
    | undefined
  >;
}) => {
  const queryParameters = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null) return; // null, undefined 제외

    if (Array.isArray(value)) {
      value.forEach((v) => {
        queryParameters.append(key, v.toString());
      });
    } else {
      queryParameters.append(key, value.toString());
    }
  });

  return queryParameters.toString();
};
