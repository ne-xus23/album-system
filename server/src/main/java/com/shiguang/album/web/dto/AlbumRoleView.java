package com.shiguang.album.web.dto;

public record AlbumRoleView(
        String role,
        String roleName,
        AlbumPerms can,
        Long ownerId,
        String ownerName,
        int visibility,
        String inviteCode,
        int memberCount,
        int pendingCount) {
}
