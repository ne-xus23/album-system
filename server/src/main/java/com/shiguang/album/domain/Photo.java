package com.shiguang.album.domain;

import java.time.LocalDateTime;

/**
 * status：0 正常、1 在回收站、2 已彻底删除。
 */
public record Photo(
        Long id,
        Long albumId,
        Long ownerId,
        String fileKey,
        String thumbKey,
        String originalName,
        long sizeBytes,
        Integer width,
        Integer height,
        LocalDateTime shotAt,
        int status,
        LocalDateTime deletedAt,
        LocalDateTime createdAt) {

    public boolean inRecycle() {
        return status == 1;
    }
}
