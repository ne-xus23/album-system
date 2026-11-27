package com.shiguang.album.web.dto;

/**
 * 请求体集中放这里，一个内部 record 对应一个接口。
 */
public final class Reqs {

    public record Register(String email, String nickname, String password) {
    }

    public record Login(String email, String password) {
    }

    public record Forgot(String email, String newPassword) {
    }

    public record Profile(String nickname, String avatarKey) {
    }

    public record Password(String oldPassword, String newPassword) {
    }

    public record AlbumBody(String name, Long categoryId) {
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
