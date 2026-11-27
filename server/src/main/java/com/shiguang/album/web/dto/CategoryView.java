package com.shiguang.album.web.dto;

import java.time.LocalDateTime;

/** 后台类别列表用：比 Category 多一个「有多少本相册在用」，按全站算，不按当前用户。 */
public record CategoryView(
        Long id,
        String name,
        int sortNo,
        int albumCount,
        LocalDateTime createdAt) {
}
