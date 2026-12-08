export function serverOrigin(value, name, protocols = ['http:', 'https:']) {
  const message = `${name}: укажите адрес веб-сервиса, например http://localhost:3108 (без /api).`;
  let url;
  try {
    url = new URL(value?.trim());
  } catch {
    throw new Error(message);
  }
  // Сверяем исходную строку с каноническим origin, чтобы отклонить учётные данные,
  // путь, параметры запроса и случайный синтаксис шаблона URL.
  if (!protocols.includes(url.protocol) || ![url.origin, `${url.origin}/`].includes(value.trim())) {
    throw new Error(message);
  }
  if (url.username || url.password) throw new Error(message);
  return url;
}

export function config(api, media) {
  const apiUrl = serverOrigin(api, 'VITE_API_URL');
  const mediaUrl = serverOrigin(media || `http://${apiUrl.hostname}:9000`, 'VITE_MEDIA_URL');
  return { apiOrigin: apiUrl.origin, mediaOrigin: mediaUrl.origin };
}