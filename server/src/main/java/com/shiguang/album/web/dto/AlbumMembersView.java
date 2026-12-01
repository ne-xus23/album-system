package com.shiguang.album.web.dto;

import java.util.List;

public record AlbumMembersView(List<AlbumMemberView> items, AlbumPerms can, long me) {
}
