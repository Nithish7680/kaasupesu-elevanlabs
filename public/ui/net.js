// The page's two kinds of request to its own server: JSON and recorded audio. A status other than 2xx is an error.
export async function postJson(url, body) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json();
}

export async function postAudio(url, blob) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': blob.type || 'audio/webm' }, body: blob });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json();
}
