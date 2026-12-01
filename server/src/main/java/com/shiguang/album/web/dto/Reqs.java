package com.shiguang.album.web.dto;

/**
 * 请求体集中放这里，一个内部 record 对应一个接口。
 */
public final class Reqs {

    public record Register(String email, String nickname, String password) {
    }

    public record Login(String email, String password) {
    }

    public record ForgotCode(String email) {
    }

    public record Forgot(String email, String code, String newPassword) {
    }

    public record Profile(String nickname, String avatarKey) {
    }

    public record Password(String oldPassword, String newPassword) {
    }

    public record AlbumBody(String name, Long categoryId, Integer visibility) {
    }

    public record Cover(Long photoId) {
    }

    public record CommentBody(String content, Long parentId) {
    }

    public record CategoryBody(String name, Integer sortNo) {
    }

    public record StatusBody(Integer status) {
    }

    /** 凭邀请码加入：想让对方以什么身份进来。 */
    public record JoinBody(String role) {
    }

    /** 调整某个成员的身份：admin / member / guest。 */
    public record MemberRoleBody(String role) {
    }

    /** 转移一作：把身份交给谁。 */
    public record TransferBody(Long userId) {
    }

    /** 相册内类别：改名和拖动排序共用，put 时用 id 指认哪一条。 */
    public record AlbumCategoryBody(Long id, String name, Integer sortNo) {
    }

    /** 照片编辑：改名、移动相册，两个字段都可以只给一个。 */
    public record PhotoEditBody(String name, Long albumId) {
    }

    private Reqs() {
    }
}
