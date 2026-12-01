package com.shiguang.album.web.dto;

public record AlbumMemberView(
        Long userId,
        String nickname,
        String email,
        String role,
        String roleName,
        String joinedAt,
        boolean isMe) {
}
