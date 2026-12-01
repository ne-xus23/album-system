package com.shiguang.album.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;

/**
 * 密码摘要：SHA-256(邮箱 + 密码 + 固定盐)，输出 64 位十六进制，正好落在 pwd_hash CHAR(64)。
 * 邮箱当每用户不同的盐，库里不存明文。
 */
public final class PasswordUtil {

    private static final String PEPPER = "shiguang-album";

    private PasswordUtil() {
    }

    public static String hash(String email, String raw) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            String src = email.toLowerCase(Locale.ROOT) + ":" + raw + ":" + PEPPER;
            byte[] out = md.digest(src.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(64);
            for (byte b : out) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 不可用", e);
        }
    }

    public static boolean matches(String email, String raw, String stored) {
        if (email == null || raw == null || stored == null) {
            return false;
        }
        return constantTimeEquals(stored, hash(email, raw));
    }

    public static boolean constantTimeEquals(String a, String b) {
        if (a == null || b == null) {
            return false;
        }
        return MessageDigest.isEqual(
                a.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8),
                b.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8));
    }
}
