package com.shiguang.album.domain;

import java.time.LocalDateTime;

/** 相册内类别：只属于一本相册，和全局 t_category 不是一套。 */
public record AlbumCategory(
        Long id,
        Long albumId,
        String name,
        int sortNo,
        LocalDateTime createdAt) {
}
