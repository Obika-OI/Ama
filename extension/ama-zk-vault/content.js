const BRIDGE_CHANNEL = 'AMA_ZK_VAULT_BRIDGE_V1';
const ALLOWED_ACTIONS = new Set(['PING', 'ENCRYPT', 'DECRYPT', 'ROTATE_KEY']);

window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  if (event.origin !== window.location.origin) return;

  const data = event.data;
  if (
    !data ||
    typeof data !== 'object' ||
    data.channel !== BRIDGE_CHANNEL ||
    data.direction !== 'TO_EXTENSION' ||
    typeof data.requestId !== 'string' ||
    !ALLOWED_ACTIONS.has(data.action)
  ) {
    return;
  }

  chrome.runtime.sendMessage(
    {
      action: data.action,
      payload: data.payload || {},
    },
    (response) => {
      const runtimeError = chrome.runtime.lastError?.message;
      window.postMessage(
        {
          channel: BRIDGE_CHANNEL,
          direction: 'FROM_EXTENSION',
          requestId: data.requestId,
          result: response?.ok ? response.result : undefined,
          error: runtimeError || (response && !response.ok ? response.error : undefined),
        },
        window.location.origin
      );
    }
  );
});
