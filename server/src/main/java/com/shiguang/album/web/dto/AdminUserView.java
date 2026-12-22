package com.shiguang.album.web.dto;

import com.shiguang.album.domain.User;

import java.time.LocalDateTime;

/** 后台用户列表的一行：比实体多一个「基础管理员」标记，前端据此决定哪些操作不能点。 */
public record AdminUserView(
        Long id,
        String email,
        String nickname,
        String avatarKey,
        int role,
        int status,
        LocalDateTime createdAt,
        boolean primary) {

    /** 前端顶栏与操作按钮按 admin 判断是否为站点管理员。 */
    public boolean isAdmin() {
        return role == 1;
    }

    public static AdminUserView of(User u, String primaryEmail) {
        return new AdminUserView(u.id(), u.email(), u.nickname(), u.avatarKey(),
                u.role(), u.status(), u.createdAt(),
                u.email() != null && u.email().equalsIgnoreCase(primaryEmail));
    }
}
