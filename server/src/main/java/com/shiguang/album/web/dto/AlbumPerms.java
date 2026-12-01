package com.shiguang.album.web.dto;

/** 当前用户在这本相册里能做什么。前端只认这组布尔值，别在页面里自己猜。 */
public record AlbumPerms(
        boolean view,
        boolean editAlbum,
        boolean setVisibility,
        boolean manageCats,
        boolean uploadMain,
        boolean uploadMember,
        boolean comment,
        boolean review,
        boolean deleteMain,
        boolean deleteOwnMemberPhoto,
        boolean manageMembers,
        boolean grantAdmin,
        boolean transfer,
        boolean invite,
        boolean removeAlbum) {
}
