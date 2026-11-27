package com.shiguang.album.domain;

import java.time.LocalDateTime;

/**
 * 评论列表用的视图：带上作者昵称和头像，省得前端再查一次。
 */
public record CommentView(
        Long id,
        Long photoId,
        Long userId,
        Long parentId,
        String content,
        String nickname,
        String avatarUrl,
        LocalDateTime createdAt) {
}
