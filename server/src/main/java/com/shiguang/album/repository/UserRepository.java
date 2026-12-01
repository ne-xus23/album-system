package com.shiguang.album.repository;

import com.shiguang.album.domain.User;

import java.util.List;
import java.util.Optional;

public interface UserRepository {

    Optional<User> findByEmail(String email);

    Optional<User> findById(long id);

    long insert(String email, String nickname, String pwdHash, int role);

    void updateProfile(long id, String nickname, String avatarKey);

    void updatePassword(long id, String pwdHash);

    void updateStatus(long id, int status);

    void updateRole(long id, int role);

    List<User> search(String keyword, int offset, int limit);

    int countSearch(String keyword);
}
