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
        LocalDateTime createdAt,
        Long albumCategoryId,
        int zone,
        int review) {

    public boolean inRecycle() {
        return status == 1;
    }

    /** 成员区：成员上传、还没通过审核的照片。 */
    public boolean inMemberZone() {
        return zone == 1;
    }
}
