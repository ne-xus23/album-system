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

    private Reqs() {
    }
}
