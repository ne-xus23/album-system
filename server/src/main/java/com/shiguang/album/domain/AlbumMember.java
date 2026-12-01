package com.shiguang.album.domain;

import java.time.LocalDateTime;

/** 相册成员：2 管理员 / 3 成员 / 4 访客。一作不在这个表里，就是 t_album.owner_id。 */
public record AlbumMember(
        Long id,
        Long albumId,
        Long userId,
        String nickname,
        int role,
        LocalDateTime createdAt) {

    public static final int ADMIN = 2;
    public static final int MEMBER = 3;
    public static final int GUEST = 4;

    public boolean isAdmin() { return role == ADMIN; }
    public boolean isMember() { return role == MEMBER; }
    public boolean isGuest() { return role == GUEST; }
}
