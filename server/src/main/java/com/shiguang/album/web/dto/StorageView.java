package com.shiguang.album.web.dto;

/** 个人空间用量：已用多少、还剩多少、几张照片几本相册。 */
public record StorageView(
        long usedBytes,
        long quotaBytes,
        long photoCount,
        long albumCount,
        long likeCount,
        long favCount) {
}
