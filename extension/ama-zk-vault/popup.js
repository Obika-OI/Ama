function sendVaultCommand(action, payload) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ action, payload: payload || {} }, (res) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (!res?.ok) {
        reject(new Error(res?.error || 'Command failed'));
        return;
      }
      resolve(res.result);
    });
  });
}

let currentUnlocked = true;

async function refreshPopup() {
  const statusBadge = document.getElementById('statusBadge');
  const fingerprintCode = document.getElementById('fingerprintCode');
  const toggleLockBtn = document.getElementById('toggleLockBtn');
  try {
    const status = await sendVaultCommand('GET_STATUS');
    currentUnlocked = Boolean(status.unlocked);
    statusBadge.textContent = currentUnlocked ? 'Unlocked (Zero-Knowledge)' : 'Vault Locked';
    statusBadge.className = currentUnlocked ? 'badge' : 'badge locked';
    fingerprintCode.textContent = status.keyFingerprint || '—';
    toggleLockBtn.textContent = currentUnlocked ? 'Lock Vault' : 'Unlock Vault';
  } catch (err) {
    statusBadge.textContent = 'Error';
    statusBadge.className = 'badge locked';
    document.getElementById('feedbackText').textContent = err.message;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  void refreshPopup();

  document.getElementById('toggleLockBtn').addEventListener('click', async () => {
    await sendVaultCommand('SET_LOCKED', { locked: currentUnlocked });
    await refreshPopup();
  });

  document.getElementById('rotateKeyBtn').addEventListener('click', async () => {
    const res = await sendVaultCommand('ROTATE_KEY');
    document.getElementById('feedbackText').textContent = `Rotated active key: ${res.keyFingerprint}`;
    await refreshPopup();
  });
});
