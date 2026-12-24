/**
 * Publish a hand record to the server and return a public shareable /clip/:id URL.
 * Automatically copies the link to the clipboard when available.
 */
export async function shareHandClip({ hand, title, heroName, createdBy } = {}) {
  if (!hand) {
    return { ok: false, error: 'Missing hand data.' };
  }

  const res = await fetch('/api/clips', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      hand,
      title: title || undefined,
      heroName: heroName || undefined,
      createdBy: createdBy || undefined,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok || !data?.id) {
    return { ok: false, error: data?.error || 'Could not create shareable hand clip.' };
  }

  const path = `/clip/${data.id}`;
  const url = `${window.location.origin}${path}`;
  let copied = false;
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      copied = true;
    }
  } catch {
    // Fallback textarea copy inside sandboxed iframes
    try {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      copied = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {
      copied = false;
    }
  }

  return { ok: true, id: data.id, path, url, copied };
}

export async function copyTextSafely(text) {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
