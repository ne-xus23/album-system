package com.shiguang.album.web.dto;

import java.util.List;

/** 相册照片：items 是主区分页结果，memberItems 是成员区（数量少，一次给全）。 */
public record AlbumPhotosView(
        List<PhotoView> items,
        int total,
        int page,
        int size,
        List<PhotoView> memberItems,
        int pending,
        String role,
        AlbumPerms can) {
}
