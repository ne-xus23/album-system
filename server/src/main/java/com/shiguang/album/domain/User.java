package com.shiguang.album.domain;

import com.fasterxml.jackson.annotation.JsonIgnore;

import java.time.LocalDateTime;

public record User(
        Long id,
        String email,
        String nickname,
        @JsonIgnore String pwdHash,
        String avatarKey,
        int role,
        int status,
        LocalDateTime createdAt) {

    public boolean isAdmin() {
        return role == 1;
    }

    public boolean isEnabled() {
        return status == 1;
    }
}
