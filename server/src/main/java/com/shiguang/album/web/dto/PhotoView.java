package com.shiguang.album.web.dto;

public record PhotoView(
        Long id,
        Long albumId,
        String albumName,
        String url,
        String thumbUrl,
        String originalName,
        long sizeBytes,
        Integer width,
        Integer height,
        String shotAt,
        String createdAt,
        String deletedAt,
        String ownerNickname,
        boolean mine,
        int status,
        int commentCount,
        Long prevId,
        Long nextId,
        Integer albumIndex,
        Integer albumTotal,
        Long albumCategoryId,
        int zone,
        int review,
        String uploaderName) {
}
