package com.shiguang.album.web;

import com.shiguang.album.storage.StoragePort;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/**
 * 文件出口：/api/files/2026/11/xxxx.jpg
 * key 由服务端生成，不含用户输入，天然避开了路径穿越。
 */
@RestController
public class FileController {

    private final StoragePort storage;

    public FileController(StoragePort storage) {
        this.storage = storage;
    }

    @GetMapping("/api/files/**")
    public ResponseEntity<byte[]> get(HttpServletRequest request) {
        String uri = URLDecoder.decode(request.getRequestURI(), StandardCharsets.UTF_8);
        String key = uri.substring(uri.indexOf("/api/files/") + "/api/files/".length());
        byte[] data = storage.get(key);

        MediaType type = switch (ext(key)) {
            case "png" -> MediaType.IMAGE_PNG;
            case "gif" -> MediaType.IMAGE_GIF;
            case "webp" -> MediaType.parseMediaType("image/webp");
            default -> MediaType.IMAGE_JPEG;
        };

        return ResponseEntity.ok()
                .contentType(type)
                .cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePublic())
                .body(data);
    }

    private String ext(String key) {
        int dot = key.lastIndexOf('.');
        return dot < 0 ? "" : key.substring(dot + 1).toLowerCase();
    }
}
