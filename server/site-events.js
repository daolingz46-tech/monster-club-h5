const releaseEvent = tag => `event: release\ndata: ${tag}\n\n`;

export function createSiteEvents() {
  const clients = new Set();
  let heartbeat;

  function broadcast(frame) {
    for (const client of clients) {
      if (!client.writableEnded && !client.destroyed && !client.write(frame)) client.destroy();
    }
  }

  function subscribe(response, tag) {
    response.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    });
    clients.add(response);
    response.once('close', () => {
      clients.delete(response);
      if (!clients.size) {
        clearInterval(heartbeat);
        heartbeat = undefined;
      }
    });
    response.write(releaseEvent(tag));
    heartbeat ??= setInterval(() => broadcast(': keepalive\n\n'), 20_000).unref();
  }

  return {
    subscribe,
    publish: tag => broadcast(releaseEvent(tag)),
    close: () => { for (const client of clients) client.end(); },
  };
}
