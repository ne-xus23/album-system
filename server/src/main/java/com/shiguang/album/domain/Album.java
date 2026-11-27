package com.shiguang.album.domain;

import java.time.LocalDateTime;

public record Album(
        Long id,
        Long ownerId,
        String name,
        Long categoryId,
        Long coverPhotoId,
        int photoCount,
        int status,
        LocalDateTime createdAt,
        LocalDateTime updatedAt) {
}
