const prefix = '/api/game/';

async function forward(request: Request): Promise<Response> {
  const incoming = new URL(request.url);
  if (!incoming.pathname.startsWith(prefix)) {
    return Response.json({ error: '없는 게임 API예요' }, { status: 404 });
  }

  const headers = new Headers();
  for (const name of ['content-type', 'x-player-id']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  try {
    const origin = process.env.MIRROR_API_ORIGIN || 'http://127.0.0.1:3000';
    const target = new URL(incoming.pathname + incoming.search, origin);
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body: request.method === 'POST' ? await request.text() : undefined,
      redirect: 'error',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(28_000)]),
    });

    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return Response.json(
      { error: 'AI 서버에 연결하지 못했어요. 서버 주소와 실행 상태를 확인해 주세요.', code: 'UPSTREAM_UNAVAILABLE', retryable: true },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export { forward as GET, forward as POST, forward as DELETE };
