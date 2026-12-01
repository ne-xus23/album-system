package com.shiguang.album.web.dto;

public record AlbumView(
        Long id,
        String name,
        Long categoryId,
        String categoryName,
        int photoCount,
        int visibility,
        Long ownerId,
        String ownerNickname,
        boolean mine,
        Long coverPhotoId,
        String coverUrl,
        String updatedAt) {
}
