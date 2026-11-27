package com.shiguang.album.domain;

import java.time.LocalDateTime;

/**
 * 评论只有一层：parentId 为空是主楼，有值是回复。
 */
public record Comment(
        Long id,
        Long photoId,
        Long userId,
        Long parentId,
        String content,
        int status,
        LocalDateTime createdAt) {
}
