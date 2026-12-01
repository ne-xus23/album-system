package com.shiguang.album.auth;

import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 忘记密码 6 位数字验证码的内存存储（演示版替代真实邮件服务）。
 * 10 分钟有效，60 秒内重复申请复用旧码，最多连续试错 5 次。
 */
@Component
public class ResetCodeStore {

    private static final Duration TTL = Duration.ofMinutes(10);
    private static final Duration COOLDOWN = Duration.ofSeconds(60);
    private static final int MAX_ATTEMPTS = 5;

    private final ConcurrentHashMap<String, Entry> store = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();

    private static final class Entry {
        final String code;
        final Instant createdAt;
        final Instant expiresAt;
        int attempts;

        Entry(String code, Instant createdAt, Instant expiresAt) {
            this.code = code;
            this.createdAt = createdAt;
            this.expiresAt = expiresAt;
        }
    }

    public String issue(String email) {
        String key = normalize(email);
        Instant now = Instant.now();
        if (store.size() > 1024) {
            store.entrySet().removeIf(e -> now.isAfter(e.getValue().expiresAt));
        }
        Entry entry = store.compute(key, (k, existing) -> {
            if (existing != null
                    && now.isBefore(existing.expiresAt)
                    && existing.attempts < MAX_ATTEMPTS
                    && Duration.between(existing.createdAt, now).compareTo(COOLDOWN) < 0) {
                return existing;
            }
            String code = String.format("%06d", random.nextInt(1_000_000));
            return new Entry(code, now, now.plus(TTL));
        });
        return entry.code;
    }

    public boolean verifyAndConsume(String email, String code) {
        if (email == null || email.isBlank() || code == null || code.isBlank()) {
            return false;
        }
        String key = normalize(email);
        String candidate = code.trim();
        Instant now = Instant.now();
        boolean[] matched = {false};
        store.computeIfPresent(key, (k, existing) -> {
            if (now.isAfter(existing.expiresAt) || existing.attempts >= MAX_ATTEMPTS) {
                return null;
            }
            boolean ok = MessageDigest.isEqual(
                    existing.code.getBytes(StandardCharsets.UTF_8),
                    candidate.getBytes(StandardCharsets.UTF_8));
            if (ok) {
                matched[0] = true;
                return null;
            }
            existing.attempts++;
            return existing.attempts >= MAX_ATTEMPTS ? null : existing;
        });
        return matched[0];
    }

    /** 仅供集成测试读取验证码，禁止在任何 HTTP 接口响应中返回。 */
    public String peekCode(String email) {
        if (email == null || email.isBlank()) {
            return null;
        }
        Entry entry = store.get(normalize(email));
        if (entry == null || Instant.now().isAfter(entry.expiresAt)) {
            return null;
        }
        return entry.code;
    }

    private String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
