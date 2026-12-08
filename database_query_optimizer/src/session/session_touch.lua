-- Атомарная проверка сессии и продление TTL (ЛР-4: сессии в Redis).
-- KEYS[1] = session:<sessionId>
-- ARGV[1] = ttl в секундах
-- Возвращает id пользователя, если сессия активна; nil, если её нет.
local userId = redis.call('GET', KEYS[1])
if not userId then
  return nil
end
redis.call('EXPIRE', KEYS[1], ARGV[1])
return userId
