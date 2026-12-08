import { Injectable, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Скрипт проверки сессии и продления TTL (см. src/session/session_touch.lua). */
const SESSION_TOUCH_SCRIPT = readFileSync(join(__dirname, 'session_touch.lua'), 'utf8');

@Injectable()
export class SessionService implements OnModuleDestroy {
  private readonly logger = new Logger(SessionService.name);
  private readonly redis: Redis;
  private readonly ttlSec: number;
  private sessionSha: string | null = null;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('REDIS_HOST', 'localhost');
    const port = this.configService.get<number>('REDIS_PORT', 6379);

    this.redis = new Redis({
      host,
      port,
      retryStrategy: (times) => Math.min(times * 100, 3000),
    });

    this.redis.on('connect', () => {
      this.logger.log(`Подключение к Redis (${host}:${port}) успешно установлено`);
    });

    this.redis.on('error', (err) => {
      this.logger.error(`Ошибка подключения к Redis: ${err?.message || err}`);
    });

    this.ttlSec = Number(this.configService.get<string>('SESSION_TTL_SEC', '3600'));
    void this.loadSessionScript();
  }

  /** Загружает Lua-скрипт в Redis и запоминает SHA для EVALSHA. */
  private async loadSessionScript(): Promise<void> {
    try {
      this.sessionSha = (await this.redis.script('LOAD', SESSION_TOUCH_SCRIPT)) as string;
      this.logger.log(`Lua-скрипт сессии загружен: sha1=${this.sessionSha}`);
    } catch (error) {
      this.logger.warn(`Не удалось загрузить Lua-скрипт сессии: ${String(error)}`);
    }
  }

  /**
   * Создаёт сессию в Redis
   * @param sessionId — уникальный идентификатор сессии (UUID)
   * @param userId — ID пользователя в PostgreSQL
   * @param ttlSec — время жизни в секундах (по методичке 3600 = 1 час)
   */
  async create(sessionId: string, userId: number, ttlSec: number = this.ttlSec): Promise<void> {
    await this.redis.setex(`session:${sessionId}`, ttlSec, String(userId));
  }

  /**
   * Получает ID пользователя по sessionId
   */
  async getUserId(sessionId: string): Promise<number | null> {
    const key = `session:${sessionId}`;
    try {
      const result = this.sessionSha
        ? await this.redis.evalsha(this.sessionSha, 1, key, String(this.ttlSec))
        : await this.redis.eval(SESSION_TOUCH_SCRIPT, 1, key, String(this.ttlSec));
      return result === null || result === undefined ? null : parseInt(String(result), 10);
    } catch (error) {
      if (String(error).includes('NOSCRIPT')) {
        this.sessionSha = null;
        await this.loadSessionScript();
        return this.getUserId(sessionId);
      }
      throw error;
    }
  }

  /**
   * Удаляет сессию (при logout)
   */
  async destroy(sessionId: string): Promise<void> {
    await this.redis.del(`session:${sessionId}`);
  }

  /**
   * Проверяет, существует ли активная сессия
   */
  async exists(sessionId: string): Promise<boolean> {
    const count = await this.redis.exists(`session:${sessionId}`);
    return count === 1;
  }

  /**
   * Получить доступ к инстансу Redis (для проверок и тестов)
   */
  getClient(): Redis {
    return this.redis;
  }

  async onModuleDestroy() {
    await this.redis.quit();
  }
}
