package com.shiguang.album.web.dto;

/** 后台数据概览：全站有多少账号、相册、照片、占多少空间、多少互动。 */
public record AdminOverview(
        long users,
        long admins,
        long albums,
        long photos,
        long trash,
        long bytes,
        long likes,
        long favs) {
}
