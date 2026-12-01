package com.shiguang.album.web.dto;

public record AlbumCategoryView(
        Long id,
        Long albumId,
        String name,
        int sortNo,
        String createdAt,
        int photoCount,
        int memberCount) {
}
