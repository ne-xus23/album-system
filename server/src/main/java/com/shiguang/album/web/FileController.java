package com.shiguang.album.web;

import com.shiguang.album.auth.SessionUid;
import com.shiguang.album.common.BizException;
import com.shiguang.album.service.PhotoService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Locale;

/**
 * 文件出口：/api/files/2026/11/xxxx.jpg
 * 反查照片记录并校验归属/可见性权限，非本人无权访问私密或回收站照片。
 */
@RestController
public class FileController {

    private static final String PREFIX = "/api/files/";

    private final PhotoService photos;

    public FileController(PhotoService photos) {
        this.photos = photos;
    }

    @GetMapping("/api/files/**")
    public ResponseEntity<byte[]> get(HttpServletRequest request, HttpSession session) {
        String uri;
        try {
            uri = URLDecoder.decode(request.getRequestURI(), StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            throw new BizException(404, "文件不存在");
        }
        int idx = uri.indexOf(PREFIX);
        if (idx < 0) {
            throw new BizException(404, "文件不存在");
        }
        String key = uri.substring(idx + PREFIX.length());
        byte[] data = photos.readFile(SessionUid.of(session), key);

        MediaType type = switch (ext(key)) {
            case "png" -> MediaType.IMAGE_PNG;
            case "gif" -> MediaType.IMAGE_GIF;
            default -> MediaType.IMAGE_JPEG;
        };

        return ResponseEntity.ok()
                .contentType(type)
                .cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePrivate())
                .body(data);
    }

    private String ext(String key) {
        int dot = key.lastIndexOf('.');
        return dot < 0 ? "" : key.substring(dot + 1).toLowerCase(Locale.ROOT);
    }
}
